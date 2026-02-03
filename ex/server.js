const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

mongoose.connect('mongodb://localhost:27017/disaster_db')
  .then(() => console.log("✅ MongoDB connected"))
  .catch(err => console.error("❌ MongoDB connection error:", err));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'home.html'));
});

const userSchema = new mongoose.Schema({
  username: String,
  email: String,
  password: String,
  agencyName: String,
  agencyCode: String,
  role: String,
  phone: String
});
const User = mongoose.model('User', userSchema);

app.post('/signup', async (req, res) => {
  try {
    const { username, email, password, agencyName, agencyCode, role, phone } = req.body;
    const existingUser = await User.findOne({email});
    if (existingUser) {
      return res.json({ success: false, message: 'Email already exists' });
    }
    const sameCode = await User.findOne({ agencyCode });
    if (sameCode && sameCode.agencyName !== agencyName) {
      return res.json({ success: false, message: 'Check Agency code' });
    }

    const newUser = new User({ username, email, password, agencyName, agencyCode, role, phone });
    await newUser.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email, password });
    if (user) {
      res.json({ success: true, user: { username: user.username, role: user.role, email: user.email, phone: user.phone } });
    } else {
      res.json({ success: false, message: 'Invalid email or password' });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
