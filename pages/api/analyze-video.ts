import { NextApiRequest, NextApiResponse } from 'next';
import { execAsync } from '../../utils/ffmpeg';
import * as tf from '@tensorflow/tfjs-node';
import * as mobilenet from '@tensorflow-models/mobilenet';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

interface VideoSegment {
  startTime: number;
  endTime: number;
  score: number;
  type: 'action' | 'speech' | 'music' | 'transition';
  confidence: number;
  objects?: string[];
  scene?: string;
}

// Initialize TensorFlow models
let mobilenetModel: mobilenet.MobileNet | null = null;
let cocoSsdModel: cocoSsd.ObjectDetection | null = null;

async function initializeModels() {
  if (!mobilenetModel || !cocoSsdModel) {
    console.log('Initializing TensorFlow models...');
    try {
      // Set TensorFlow backend
      await tf.setBackend('tensorflow');
      await tf.ready();
      
      // Load models
      [mobilenetModel, cocoSsdModel] = await Promise.all([
        mobilenet.load(),
        cocoSsd.load()
      ]);
      console.log('TensorFlow models initialized successfully');
    } catch (error) {
      console.error('Error initializing TensorFlow models:', error);
      throw error;
    }
  }
  return { mobilenetModel, cocoSsdModel };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoPath } = req.body;

  if (!videoPath) {
    return res.status(400).json({ error: 'Video path is required' });
  }

  try {
    // Initialize models first
    await initializeModels();

    // Create temp directory for analysis
    const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'video-analysis-'));
    console.log('Created temp directory:', tempDir);

    // Extract frames for analysis
    const framesDir = path.join(tempDir, 'frames');
    await fs.promises.mkdir(framesDir);
    
    // Extract frames every second
    await execAsync(`ffmpeg -i "${videoPath}" -vf "fps=1" "${framesDir}/frame_%d.jpg"`);
    
    // Extract audio for analysis
    const audioPath = path.join(tempDir, 'audio.wav');
    await execAsync(`ffmpeg -i "${videoPath}" -vn -acodec pcm_s16le -ar 44100 -ac 2 "${audioPath}"`);

    // Analyze frames
    const frames = await fs.promises.readdir(framesDir);
    const segments: VideoSegment[] = [];
    let previousFrameObjects: string[] = [];
    
    for (let i = 0; i < frames.length; i++) {
      const framePath = path.join(framesDir, frames[i]);
      const frame = await fs.promises.readFile(framePath);
      
      try {
        // Convert frame to tensor
        const image = tf.node.decodeImage(frame);
        const resized = tf.image.resizeBilinear(image, [224, 224]);
        const normalized = resized.div(255.0);
        const batched = normalized.expandDims(0);

        // Get predictions from both models
        const [mobilenetPred, cocoSsdPred] = await Promise.all([
          mobilenetModel!.classify(batched),
          cocoSsdModel!.detect(batched)
        ]);

        // Calculate scene change score
        const currentObjects = cocoSsdPred.map(pred => pred.class);
        const objectChangeScore = calculateObjectChangeScore(previousFrameObjects, currentObjects);
        previousFrameObjects = currentObjects;

        // Calculate action score based on object movement
        const actionScore = objectChangeScore;

        // Calculate scene score based on mobilenet predictions
        const sceneScore = mobilenetPred.reduce((max, pred) => Math.max(max, pred.probability), 0);

        // Create segment if scores are high enough
        if (actionScore > 0.3 || sceneScore > 0.7) {
          segments.push({
            startTime: i,
            endTime: i + 1,
            score: Math.max(actionScore, sceneScore),
            type: actionScore > sceneScore ? 'action' : 'transition',
            confidence: Math.max(actionScore, sceneScore),
            objects: currentObjects,
            scene: mobilenetPred[0]?.className
          });
        }

        // Clean up tensors
        tf.dispose([image, resized, normalized, batched]);
      } catch (error) {
        console.error(`Error processing frame ${i}:`, error);
        continue; // Skip this frame and continue with the next one
      }
    }

    // Merge overlapping segments
    const mergedSegments = mergeSegments(segments);

    // Sort segments by score
    mergedSegments.sort((a, b) => b.score - a.score);

    // Take top 3 segments
    const topSegments = mergedSegments.slice(0, 3);

    // Clean up
    await fs.promises.rm(tempDir, { recursive: true, force: true });

    res.status(200).json({ segments: topSegments });
  } catch (error) {
    console.error('Error analyzing video:', error);
    res.status(500).json({ 
      error: 'Failed to analyze video',
      details: error instanceof Error ? error.message : 'An unexpected error occurred'
    });
  }
}

function calculateObjectChangeScore(previous: string[], current: string[]): number {
  if (previous.length === 0) return 0.5; // First frame gets a medium score
  
  const previousSet = new Set(previous);
  const currentSet = new Set(current);
  
  // Calculate Jaccard distance using Array methods instead of Set spread
  const intersection = Array.from(previousSet).filter(x => currentSet.has(x));
  const union = Array.from(new Set([...Array.from(previousSet), ...Array.from(currentSet)]));
  
  return 1 - (intersection.length / union.length);
}

function mergeSegments(segments: VideoSegment[]): VideoSegment[] {
  if (segments.length === 0) return [];

  // Sort segments by start time
  segments.sort((a, b) => a.startTime - b.startTime);

  const merged: VideoSegment[] = [];
  let current = segments[0];

  for (let i = 1; i < segments.length; i++) {
    const next = segments[i];
    
    // If segments overlap or are adjacent
    if (next.startTime <= current.endTime + 1) {
      // Merge segments
      current = {
        startTime: current.startTime,
        endTime: Math.max(current.endTime, next.endTime),
        score: (current.score + next.score) / 2,
        type: current.score > next.score ? current.type : next.type,
        confidence: (current.confidence + next.confidence) / 2,
        objects: Array.from(new Set([...(current.objects || []), ...(next.objects || [])])),
        scene: current.scene
      };
    } else {
      merged.push(current);
      current = next;
    }
  }

  merged.push(current);
  return merged;
} 