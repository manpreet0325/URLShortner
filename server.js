// server.js
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const shortid = require("shortid");
const rateLimit = require("express-rate-limit");
const app = express();


const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per window
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});


// Middleware
app.use(limiter);
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// MongoDB Connection
mongoose.connect(
  "mongodb+srv://20051757_db_user:EZGSdoVRCPwWxNiF@cluster0.mvhvvpx.mongodb.net/",
  {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  }
);

// URL Schema
const urlSchema = new mongoose.Schema({
  originalUrl: {
    type: String,
    required: true,
  },
  shortCode: {
    type: String,
    required: true,
    unique: true,
  },
  clicks: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  lastAccessed: {
    type: Date,
    default: null,
  },
});

const Url = mongoose.model("Url", urlSchema);

// API Routes

// 1. Shorten URL
app.post("/api/shorten", async (req, res) => {
  try {
    const { url } = req.body;

    // Validate URL
    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    // Check if URL already exists
    let urlDoc = await Url.findOne({ originalUrl: url });

    if (urlDoc) {
      return res.json({
        shortUrl: `${req.protocol}://${req.get("host")}/${urlDoc.shortCode}`,
        shortCode: urlDoc.shortCode,
        originalUrl: urlDoc.originalUrl,
      });
    }

    // Generate short code
    const shortCode = shortid.generate();

    // Create new URL document
    urlDoc = new Url({
      originalUrl: url,
      shortCode: shortCode,
    });

    await urlDoc.save();

    res.json({
      shortUrl: `${req.protocol}://${req.get("host")}/${shortCode}`,
      shortCode: shortCode,
      originalUrl: url,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

// 2. Redirect to original URL
app.get("/:shortCode", async (req, res) => {
  try {
    const { shortCode } = req.params;

    const urlDoc = await Url.findOne({ shortCode });

    if (!urlDoc) {
      return res.status(404).json({ error: "URL not found" });
    }

    // Increment click count
    urlDoc.clicks += 1;
    urlDoc.lastAccessed = new Date();
    await urlDoc.save();

    // Redirect to original URL
    res.redirect(urlDoc.originalUrl);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

// 3. Get all URLs (for dashboard)
app.get("/api/urls", async (req, res) => {
  try {
    const urls = await Url.find().sort({ createdAt: -1 });
    res.json(urls);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

// 4. Get analytics for a specific URL
app.get("/api/analytics/:shortCode", async (req, res) => {
  try {
    const { shortCode } = req.params;
    const urlDoc = await Url.findOne({ shortCode });

    if (!urlDoc) {
      return res.status(404).json({ error: "URL not found" });
    }

    res.json(urlDoc);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

// 5. Delete URL
app.delete("/api/urls/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await Url.findByIdAndDelete(id);
    res.json({ message: "URL deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

// 6. Get dashboard stats
app.get("/api/stats", async (req, res) => {
  try {
    const totalUrls = await Url.countDocuments();
    const totalClicks = await Url.aggregate([
      { $group: { _id: null, total: { $sum: "$clicks" } } },
    ]);

    const topUrls = await Url.find().sort({ clicks: -1 }).limit(5);

    res.json({
      totalUrls,
      totalClicks: totalClicks[0]?.total || 0,
      topUrls,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
