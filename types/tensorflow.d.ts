declare module '@tensorflow/tfjs-node' {
  export * from '@tensorflow/tfjs';
  export function setBackend(backend: string): Promise<void>;
  export function ready(): Promise<void>;
  export const node: {
    decodeImage: (buffer: Buffer) => any;
  };
}

declare module '@tensorflow-models/mobilenet' {
  export interface MobileNet {
    classify: (input: any) => Promise<Array<{ className: string; probability: number }>>;
  }
  export function load(): Promise<MobileNet>;
}

declare module '@tensorflow-models/coco-ssd' {
  export interface ObjectDetection {
    detect: (input: any) => Promise<Array<{ class: string; score: number }>>;
  }
  export function load(): Promise<ObjectDetection>;
} 