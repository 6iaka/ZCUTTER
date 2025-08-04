# ZCutter - Video Management Application

ZCutter is a comprehensive video management application built with Next.js, TypeScript, and modern web technologies.

## Features

- Video upload and management
- Video processing and editing
- TikTok integration
- Dropbox integration
- Automated video analysis
- Clip generation and management

## Tech Stack

- **Frontend**: Next.js, React, TypeScript
- **Styling**: Tailwind CSS
- **Database**: Prisma ORM
- **Authentication**: NextAuth.js
- **Video Processing**: FFmpeg
- **AI/ML**: TensorFlow.js

## Getting Started

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up environment variables
4. Run the development server: `npm run dev`

## Environment Variables

Create a `.env` file with the following variables:

```
DATABASE_URL=your_database_url
NEXTAUTH_SECRET=your_nextauth_secret
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

## Project Structure

- `/components` - React components
- `/pages` - Next.js pages and API routes
- `/lib` - Utility functions and database setup
- `/public` - Static assets
- `/prisma` - Database schema and migrations
- `/scripts` - Utility scripts

## License

MIT License 