# Pentest Book Summarizer

A lightweight web app for uploading penetration testing books or text documents, extracting their content, and generating structured study guides and summaries with Gemini.

## Features

- Upload PDF or plain-text documents
- Extract and store processed text
- Generate AI-powered summaries and study materials
- Browse uploaded books from a simple web interface
- Delete uploaded content when no longer needed

## Tech Stack

- Node.js
- Express
- Multer
- PDF parsing
- Vanilla JavaScript frontend

## Project Structure

- `server.js` – backend API and file processing
- `public/` – frontend HTML, CSS, and JavaScript
- `uploads/` – uploaded source files
- `data/processed/` – extracted text and metadata
- `data/summaries/` – generated summary output

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```

3. Start the application:
   ```bash
   npm start
   ```

4. Open your browser and visit:
   ```text
   http://localhost:3000
   ```

## API Endpoints

- `GET /api/books` – List uploaded books
- `POST /api/upload` – Upload and process a document
- `DELETE /api/books/:id` – Delete a book
- `GET /api/books/:id/summary` – Retrieve a cached summary
- `POST /api/books/:id/summary` – Generate a new summary

## Notes

- Large PDF files may be truncated before sending to the AI service to avoid request size limits.
- The app stores processed files locally in the `data/` and `uploads/` directories.

## License

This project is provided as-is for educational and personal use.
