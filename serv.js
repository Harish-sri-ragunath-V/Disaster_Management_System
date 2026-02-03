const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

// Configure session middleware
app.use(session({
  secret: 'disaster-management-secret',
  resave: false,
  saveUninitialized: true,
  cookie: {
    secure: false, // Set to true if using HTTPS
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1 * 30 * 60 * 1000 // 30 mins
  }
}));
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', 'http://localhost:5000'); // Your client origin
  res.header('Access-Control-Allow-Credentials', true);
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  next();
});
mongoose.connect('mongodb+srv://harish:hari123asdf@cluster0.szhbmmb.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0')
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.error("MongoDB connection error:", err));

// User Schema
const userSchema = new mongoose.Schema({
  username: String,
  email: { type: String, unique: true },
  password: String,
  agencyName: String,
  agencyCode: String,
  role: { type: String, enum: ['admin', 'user', 'responder'], default: 'user' },
  phone: String,
  personnelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Personnel' },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

// Incident Schema
const incidentSchema = new mongoose.Schema({
  type: String,
  priority: String,
  location: String,
  reporter: String,
  contact: String,
  description: String,
  status: { type: String, default: 'reported' },
  timestamp: { type: Date, default: Date.now },
  reportedBy: String,
  agencyCode: String
});
const Incident = mongoose.model('Incident', incidentSchema);

// Resource Schema
const resourceSchema = new mongoose.Schema({
  type: String,
  name: String,
  quantity: Number,
  location: String,
  status: { type: String, default: 'available' },
  contact: String,
  notes: String,
  timestamp: { type: Date, default: Date.now },
  addedBy: String,
  agencyCode: String
});
const Resource = mongoose.model('Resource', resourceSchema);


// Personnel Schema
const personnelSchema = new mongoose.Schema({
  name: String,
  role: String,
  contact: String,
  email: { type: String, unique: true },
  department: String,
  status: { type: String, default: 'off-duty' },
  skills: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  agencyCode: String,
  timestamp: { type: Date, default: Date.now }
});
const Personnel = mongoose.model('Personnel', personnelSchema);
// Communication Schema
const communicationSchema = new mongoose.Schema({
  type: String,
  priority: String,
  audience: String,
  sender: String,
  message: String,
  location: String,
  timestamp: { type: Date, default: Date.now },
  sentBy: String,
  agencyCode: String
});
const Communication = mongoose.model('Communication', communicationSchema);

// Activity Log Schema
const activityLogSchema = new mongoose.Schema({
  activity: String,
  timestamp: { type: Date, default: Date.now },
  user: String,
  agencyCode: String
});
const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

// Middleware to check authentication
const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  next();
};

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'home.html'));
});

app.get('/admin.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/user.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'user.html'));
});

app.post('/signup', async (req, res) => {
  try {
    const { username, email, password, agencyName, agencyCode, role, phone } = req.body;

    // Validate required fields
    if (!username || !email || !password || !agencyName || !agencyCode || !role) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }

    // Map signup role to personnel role
    let personnelRole;
    if (role === 'admin') {
      personnelRole = 'commander';
    } else {
      personnelRole = 'responder'; // or other default role
    }

    // Create both user and personnel records
    const { user } = await createLinkedRecords(
      {
        username,
        email,
        password,
        phone,
        agencyName,
        agencyCode
      },
      {
        name: username,
        role: personnelRole,
        contact: phone,
        email,
        department: agencyName,
        status: 'off-duty'
      },
      agencyCode
    );

    res.json({
      success: true,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        agencyName: user.agencyName
      }
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({
      success: false,
      message: 'Server error during signup',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email, password });
    if (user) {
      // Store user in session
      req.session.user = {
        id: user._id,
        username: user.username,
        name: user.username,
        role: user.role,
        email: user.email,
        phone: user.phone,
        agencyName: user.agencyName,
        agencyCode: user.agencyCode
      };
      req.session.save((err) => {
        if (err) {
          console.error('Session save error:', err);
          return res.status(500).json({ success: false, message: 'Session error' });
        }
        console.log('Session set on login:', req.session.user);
        res.json({
          success: true,
          user: req.session.user
        });
      });
    } else {
      res.json({ success: false, message: 'Invalid email or password' });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Get current user session
app.get('/api/user', requireAuth, (req, res) => {
  console.log('Session accessed on /api/user:', req.session.user);
  if (req.session.user) {
    res.json({ success: true, user: req.session.user });
  } else if (req.session.userId) {
    // Fallback: fetch user from DB if session only has userId
    User.findById(req.session.userId).then(user => {
      if (user) {
        res.json({
          success: true, user: {
            id: user._id,
            username: user.username,
            name: user.username,
            role: user.role,
            email: user.email,
            phone: user.phone,
            agencyName: user.agencyName,
            agencyCode: user.agencyCode
          }
        });
      } else {
        res.json({ success: false });
      }
    }).catch(err => {
      console.error('Error fetching user from DB:', err);
      res.json({ success: false });
    });
  } else {
    res.json({ success: false });
  }
});

// Incident APIs
app.get('/api/incidents', requireAuth, async (req, res) => {
  try {
    const incidents = await Incident.find({ agencyCode: req.session.user.agencyCode }).sort({ timestamp: -1 });
    res.json({ success: true, incidents });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching incidents' });
  }
});

app.post('/api/incidents', requireAuth, async (req, res) => {
  try {
    const incidentData = {
      ...req.body,
      reportedBy: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    };
    const incident = new Incident(incidentData);
    await incident.save();

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `New ${incident.priority} priority ${incident.type} incident ${incident.status} at ${incident.location}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, incident });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating incident' });
  }
});

app.put('/api/incidents/:id', requireAuth, async (req, res) => {
  try {
    const incident = await Incident.findByIdAndUpdate(req.params.id, req.body, { new: true });

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Incident status updated: ${incident.location} to ${incident.status}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, incident });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error updating incident' });
  }
});

app.delete('/api/incidents/:id', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const incident = await Incident.findByIdAndDelete(req.params.id);

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Incident deleted: ${incident.location} (${incident.type})`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error deleting incident' });
  }
});

// Resource APIs
app.get('/api/resources', requireAuth, async (req, res) => {
  try {
    const resources = await Resource.find({ agencyCode: req.session.user.agencyCode }).sort({ timestamp: -1 });
    res.json({ success: true, resources });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching resources' });
  }
});

app.post('/api/resources', requireAuth, async (req, res) => {
  try {
    const resourceData = {
      ...req.body,
      addedBy: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    };
    const resource = new Resource(resourceData);
    await resource.save();

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Resource added: ${resource.name} (${resource.type})`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, resource });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating resource' });
  }
});

app.put('/api/resources/:id', requireAuth, async (req, res) => {
  try {
    const resource = await Resource.findByIdAndUpdate(req.params.id, req.body, { new: true });

    const activityLog = new ActivityLog({
      activity: `Resource status updated: ${resource.name} to ${resource.status}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, resource });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error updating resource' });
  }
});

app.delete('/api/resources/:id', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const resource = await Resource.findByIdAndDelete(req.params.id);

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Resource deleted: ${resource.name} (${resource.type})`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error deleting resource' });
  }
});

// Personnel APIs
app.get('/api/personnel', requireAuth, async (req, res) => {
  try {
    const personnel = await Personnel.find({ agencyCode: req.session.user.agencyCode }).sort({ timestamp: -1 });
    res.json({ success: true, personnel });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching personnel' });
  }
});

app.post('/api/personnel', requireAuth, async (req, res) => {
  try {
    const { name, email, role, contact, department, status, skills } = req.body;
    const agencyCode = req.session.user.agencyCode;

    // Check if user exists
    let user = await User.findOne({ email });
    let personnel;

    if (!user) {
      // Create new user with generated password
      const password = Math.random().toString(36).slice(-8); // Simple random password
      const result = await createLinkedRecords(
        {
          username: name,
          email,
          password,
          phone: contact,
          agencyName: req.session.user.agencyName,
          agencyCode
        },
        {
          name,
          role,
          contact,
          email,
          department,
          status,
          skills
        },
        agencyCode
      );
      user = result.user;
      personnel = result.personnel;
    } else {
      // Always create a personnel record for the user
      personnel = new Personnel({
        name,
        role,
        contact,
        email,
        department,
        status,
        skills,
        userId: user._id,
        agencyCode
      });
      await personnel.save();

      // Link personnel to user if not already linked
      if (!user.personnelId) {
        user.personnelId = personnel._id;
        await user.save();
      }
    }

    res.json({ success: true, personnel });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating personnel' });
  }
});
app.get('/api/admin/agency-members', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const members = await User.aggregate([
      { $match: { agencyCode: req.session.user.agencyCode } },
      {
        $lookup: {
          from: 'personnel',
          localField: 'personnelId',
          foreignField: '_id',
          as: 'personnel'
        }
      },
      { $unwind: { path: '$personnel', preserveNullAndEmptyArrays: true } },
      { $sort: { 'personnel.role': 1, username: 1 } }
    ]);

    res.json({ success: true, members });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching members' });
  }
});

app.put('/api/personnel/:id', requireAuth, async (req, res) => {
  try {
    const person = await Personnel.findByIdAndUpdate(req.params.id, req.body, { new: true });

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Personnel status updated: ${person.name} to ${person.status}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, personnel: person });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error updating personnel' });
  }
});

app.delete('/api/personnel/:id', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const person = await Personnel.findByIdAndDelete(req.params.id);

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `Personnel deleted: ${person.name} (${person.role})`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error deleting personnel' });
  }
});
// Get all users from the same agency (for admin)
app.get('/api/admin/agency-users', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const users = await User.find({ agencyCode: req.session.user.agencyCode })
      .select('-password') // Exclude sensitive data
      .populate('personnelDetails') // If you added the reference
      .sort({ createdAt: -1 });

    res.json({ success: true, users });
  } catch (err) {
    console.error('Error fetching agency users:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching agency users',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// Communication APIs
app.get('/api/communications', requireAuth, async (req, res) => {
  try {
    const communications = await Communication.find({ agencyCode: { $ne: req.session.user.agencyCode }/*,type :{$ne : 'all-clear'}*/ }).sort({ timestamp: -1 });
    res.json({ success: true, communications });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching communications' });
  }
});

app.post('/api/communications', requireAuth, async (req, res) => {
  try {
    const commData = {
      ...req.body,
      sentBy: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    };
    const communication = new Communication(commData);
    await communication.save();

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `${communication.type.toUpperCase()} alert sent to ${communication.audience}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true, communication });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating communication' });
  }
});

// Activity Log API
app.get('/api/activity-logs', requireAuth, async (req, res) => {
  try {
    const logs = await ActivityLog.find({ agencyCode: req.session.user.agencyCode })
      .sort({ timestamp: -1 })
      .limit(5);
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching activity logs' });
  }
});

// Dashboard stats API
app.get('/api/dashboard-stats', requireAuth, async (req, res) => {
  try {
    console.log('Dashboard stats request received');
    console.log('Session:', req.session);
    if (!req.session.user) {
      console.error('Dashboard stats error: No user in session');
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    console.log('User in session:', req.session.user);
    const agencyCode = req.session.user.agencyCode;
    if (!agencyCode) {
      console.error('Dashboard stats error: No agencyCode in user session:', req.session.user);
      return res.status(400).json({ success: false, message: 'No agency code found' });
    }
    console.log('Using agencyCode:', agencyCode);
    const totalIncidents = await Incident.countDocuments({ agencyCode });
    const activeIncidents = await Incident.countDocuments({ agencyCode, status: { $ne: 'resolved' } });
    const totalResources = await Resource.countDocuments({ agencyCode });
    const availableResources = await Resource.countDocuments({ agencyCode, status: 'available' });
    const totalPersonnel = await Personnel.countDocuments({ agencyCode });
    const onDutyPersonnel = await Personnel.countDocuments({ agencyCode, status: 'on-duty' });
    console.log('Dashboard stats calculated:', {
      totalIncidents,
      activeIncidents,
      totalResources,
      availableResources,
      totalPersonnel,
      onDutyPersonnel
    });
    res.json({
      success: true,
      stats: {
        totalIncidents,
        activeIncidents,
        totalResources,
        availableResources,
        totalPersonnel,
        onDutyPersonnel
      }
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    res.status(500).json({ success: false, message: 'Error fetching dashboard stats', error: err.message });
  }
});

// Admin - Get all users (admin only)
app.get('/api/admin/users', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const users = await User.find({ agencyCode: req.session.user.agencyCode })
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching users' });
  }
});

// Admin - Delete user (admin only)
app.delete('/api/admin/users/:id', requireAuth, async (req, res) => {
  try {
    if (req.session.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    if (req.params.id === req.session.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
    }

    const user = await User.findByIdAndDelete(req.params.id);

    // Add to activity log
    const activityLog = new ActivityLog({
      activity: `User deleted: ${user.username}`,
      user: req.session.user.username,
      agencyCode: req.session.user.agencyCode
    });
    await activityLog.save();

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error deleting user' });
  }
});
// Helper function to create linked records
async function createLinkedRecords(userData, personnelData, agencyCode) {
  try {
    // Create User first
    const user = new User({
      username: userData.username,
      email: userData.email,
      password: userData.password,
      phone: userData.phone,
      agencyName: userData.agencyName,
      agencyCode: agencyCode,
      role: personnelData.role === 'commander' ? 'admin' : 'user'
    });
    await user.save();

    // Create Personnel with user reference
    const personnel = new Personnel({
      ...personnelData,
      userId: user._id,
      agencyCode,
      email: user.email
    });
    await personnel.save();

    // Update User with personnel reference
    user.personnelId = personnel._id;
    await user.save();

    return { user, personnel };
  } catch (error) {
    // Clean up if any operation fails
    if (user && user._id) await User.deleteOne({ _id: user._id });
    if (personnel && personnel._id) await Personnel.deleteOne({ _id: personnel._id });
    throw error;
  }
}
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});