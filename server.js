import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import pdfParse from 'pdf-parse';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = express.static ? '' : path.fileURLToPath(new URL('.', import.meta.url));

const app = express();
const PORT = process.env.PORT || 3000;

// Enforce request body size limit for large payloads (e.g. when uploading texts or logs)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer for File Uploads
const uploadDir = path.join(__dirname, 'uploads');
const processedDir = path.join(__dirname, 'data', 'processed');
const summariesDir = path.join(__dirname, 'data', 'summaries');

// Ensure directories exist
[uploadDir, processedDir, summariesDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate safe, unique filename
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

// Helper: Parse PDF and extract text
async function parsePdf(filePath) {
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdfParse(dataBuffer);
  return {
    text: data.text,
    pages: data.numpages || 0
  };
}

// 1. GET /api/books - List all books
app.get('/api/books', (req, res) => {
  try {
    const files = fs.readdirSync(uploadDir);
    const books = [];

    files.forEach(file => {
      const bookId = file;
      const metaPath = path.join(processedDir, `${bookId}.meta.json`);
      let meta = {};
      
      if (fs.existsSync(metaPath)) {
        try {
          meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        } catch (e) {
          console.error(`Error reading metadata for ${bookId}:`, e);
        }
      }

      const txtPath = path.join(processedDir, `${bookId}.txt`);
      const summaryPath = path.join(summariesDir, `${bookId}.json`);

      books.push({
        id: bookId,
        name: meta.originalName || bookId.substring(bookId.indexOf('-') + 1),
        size: meta.size || fs.statSync(path.join(uploadDir, file)).size,
        pages: meta.pages || 0,
        parsed: fs.existsSync(txtPath),
        summarized: fs.existsSync(summaryPath),
        uploadedAt: meta.uploadedAt || fs.statSync(path.join(uploadDir, file)).birthtime
      });
    });

    // Sort by uploaded time descending
    books.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
    res.json({ success: true, books });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 2. POST /api/upload - Upload and process a book
app.post('/api/upload', upload.single('book'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const bookId = req.file.filename;
    const isPdf = req.file.mimetype === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf');

    let text = '';
    let pages = 0;

    if (isPdf) {
      const parsed = await parsePdf(filePath);
      text = parsed.text;
      pages = parsed.pages;
    } else {
      // Treat as plain text
      text = fs.readFileSync(filePath, 'utf8');
      // Approximate pages (e.g. 500 words per page)
      const words = text.split(/\s+/).length;
      pages = Math.max(1, Math.ceil(words / 500));
    }

    // Save extracted text
    const textPath = path.join(processedDir, `${bookId}.txt`);
    fs.writeFileSync(textPath, text, 'utf8');

    // Save metadata
    const meta = {
      originalName: req.file.originalname,
      size: req.file.size,
      pages,
      uploadedAt: new Date()
    };
    fs.writeFileSync(path.join(processedDir, `${bookId}.meta.json`), JSON.stringify(meta), 'utf8');

    res.json({
      success: true,
      book: {
        id: bookId,
        name: req.file.originalname,
        size: req.file.size,
        pages,
        parsed: true,
        summarized: false,
        uploadedAt: meta.uploadedAt
      }
    });
  } catch (error) {
    console.error('Upload processing error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. DELETE /api/books/:id - Delete a book
app.delete('/api/books/:id', (req, res) => {
  try {
    const bookId = req.params.id;

    const filesToDelete = [
      path.join(uploadDir, bookId),
      path.join(processedDir, `${bookId}.txt`),
      path.join(processedDir, `${bookId}.meta.json`),
      path.join(summariesDir, `${bookId}.json`)
    ];

    filesToDelete.forEach(file => {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. GET /api/books/:id/summary - Get cached summary
app.get('/api/books/:id/summary', (req, res) => {
  try {
    const bookId = req.params.id;
    const summaryPath = path.join(summariesDir, `${bookId}.json`);

    if (!fs.existsSync(summaryPath)) {
      return res.status(404).json({ success: false, error: 'Summary not found' });
    }

    const summaryData = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    res.json({ success: true, summary: summaryData });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. POST /api/books/:id/summary - Generate summary using Gemini
app.post('/api/books/:id/summary', async (req, res) => {
  try {
    const bookId = req.params.id;
    const clientApiKey = req.headers['x-api-key'] || req.body.apiKey;
    const apiKey = clientApiKey || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'Gemini API Key is required' });
    }

    const txtPath = path.join(processedDir, `${bookId}.txt`);
    if (!fs.existsSync(txtPath)) {
      return res.status(404).json({ success: false, error: 'Book text not found' });
    }

    let bookText = fs.readFileSync(txtPath, 'utf8');
    
    // Prevent sending more than 2,000,000 characters (~500,000 tokens) to avoid hitting request size limits.
    // If it's too large, we grab a uniform sample of the text.
    if (bookText.length > 2000000) {
      console.log(`Book is too large (${bookText.length} chars). Truncating to fit API limits...`);
      bookText = bookText.substring(0, 1800000) + "\n\n[... BOOK TRUNCATED DUE TO SIZE LIMITS ...]";
    }

    const systemInstruction = `You are an expert penetration testing instructor and book analyst. Your task is to analyze the provided book content and generate a highly comprehensive, structured study guide in JSON format.
The output JSON must contain exactly the following keys:
{
  "executiveSummary": "A detailed overview of the book's purpose, scope, target audience, and primary methodologies.",
  "keyConcepts": [
    {
      "concept": "Concept name (e.g., Active Directory Enumeration, SQL Injection)",
      "description": "Thorough, clear explanation of the concept based on the book.",
      "importance": "Why this is critical to understand for a penetration tester."
    }
  ],
  "workflows": [
    {
      "title": "Methodology or workflow name (e.g., Port Scanning Phase, Buffer Overflow Steps)",
      "steps": [
        "Detailed step 1...",
        "Detailed step 2..."
      ]
    }
  ],
  "commandCheatSheet": [
    {
      "command": "Actual command line syntax (e.g., nmap -sS -A -p- <target>)",
      "purpose": "What exactly this command does and what flags represent.",
      "context": "When or why a penetration tester should use this command."
    }
  ],
  "studyQuestions": [
    {
      "question": "A multiple-choice practice question based on the book.",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answerIndex": 0,
      "explanation": "Detailed explanation of why this answer is correct and others are incorrect."
    }
  ]
}

Guidelines:
1. Extract at least 8 key concepts.
2. Extract at least 3-4 detailed workflows.
3. Extract at least 10 terminal command lines (e.g. nmap, msfconsole, gobuster, sqlmap, bloodhound, etc.). If no commands are in the book, extract important analytical processes.
4. Generate 5-10 practice questions.
5. Ground everything strictly on the book.
6. The response must be a single valid JSON object. Do not include markdown blocks like \`\`\`json outside the JSON output. Just output the raw JSON text.`;

    const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const response = await fetch(apiURL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `Analyze this book and generate the study JSON. Book Content:\n\n${bookText}` }]
          }
        ],
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || `Gemini API returned status ${response.status}`);
    }

    const result = await response.json();
    const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!responseText) {
      throw new Error('Failed to generate summary content from Gemini API.');
    }

    // Clean and validate JSON
    let summaryJson;
    try {
      summaryJson = JSON.parse(responseText);
    } catch (e) {
      console.log('Gemini output was not perfect JSON, trying to extract JSON substring...');
      // Fallback: extract JSON if it was wrapped in markdown blocks
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        summaryJson = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Response is not valid JSON and could not be extracted.');
      }
    }

    // Save to summaries directory
    const summaryPath = path.join(summariesDir, `${bookId}.json`);
    fs.writeFileSync(summaryPath, JSON.stringify(summaryJson, null, 2), 'utf8');

    res.json({ success: true, summary: summaryJson });
  } catch (error) {
    console.error('Summarization error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. POST /api/books/:id/chat - Book Q&A Chat
app.post('/api/books/:id/chat', async (req, res) => {
  try {
    const bookId = req.params.id;
    const { message, history } = req.body;
    const clientApiKey = req.headers['x-api-key'] || req.body.apiKey;
    const apiKey = clientApiKey || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'Gemini API Key is required' });
    }

    if (!message) {
      return res.status(400).json({ success: false, error: 'Message is required' });
    }

    const txtPath = path.join(processedDir, `${bookId}.txt`);
    if (!fs.existsSync(txtPath)) {
      return res.status(404).json({ success: false, error: 'Book text not found' });
    }

    let bookText = fs.readFileSync(txtPath, 'utf8');
    
    // Prevent sending more than 2,000,000 characters (~500,000 tokens)
    if (bookText.length > 2000000) {
      bookText = bookText.substring(0, 1800000) + "\n\n[... BOOK TRUNCATED TO FIT API CONTEXT SIZE ...]";
    }

    const systemInstruction = `You are an expert penetration testing tutor and book assistant. Your goal is to help the student learn from the provided book.
Ground your answers strictly on the book context below. Cite specific chapters, sections, or page themes if possible.
If the answer cannot be found in the book, try to help the student using general cybersecurity and pentesting knowledge, but EXPLICITLY state: "Note: This information is not directly found in the book, but represents general pentesting knowledge."
Always present commands, payloads, or terminal syntax in markdown code blocks. Keep your responses structured, clear, and educational.

=== BOOK CONTEXT ===
${bookText}`;

    // Format chat history to Gemini standard
    const formattedContents = [];
    if (Array.isArray(history)) {
      history.forEach(turn => {
        if (turn.role && turn.parts) {
          formattedContents.push({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: typeof turn.parts === 'string' ? [{ text: turn.parts }] : turn.parts
          });
        }
      });
    }

    // Add current user message
    formattedContents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const response = await fetch(apiURL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: formattedContents,
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        generationConfig: {
          temperature: 0.3
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || `Gemini API returned status ${response.status}`);
    }

    const result = await response.json();
    const answer = result.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!answer) {
      throw new Error('Failed to get a response from Gemini API.');
    }

    res.json({ success: true, answer });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
