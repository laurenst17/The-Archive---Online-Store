import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import hbs from 'hbs';
import session from 'express-session';
import multer from 'multer';
import fs from 'fs';

dotenv.config();

import { User, Listing } from './db.mjs';
import {
  register,
  login,
  startAuthenticatedSession,
  endAuthenticatedSession
} from './auth.mjs';

mongoose.connect(process.env.DSN, {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.set('view engine', 'hbs');
app.set('view options', { layout: 'index' });
app.set('views', path.join(__dirname, 'views'));

const uploadPath = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadPath),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${file.fieldname}${ext}`);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/png', 'image/jpeg'];
    if (allowedTypes.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PNG and JPG are allowed'));
  }
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: 'luxury-secret',
  resave: false,
  saveUninitialized: false
}));

app.get('/', async (req, res) => {
  try {
    const listings = await Listing.find().populate('user').sort({ createdAt: -1 });
    res.render('main', { title: 'LuxuryFinder Home', listings, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading homepage listings');
  }
});

// Filtered category routes
const categories = ['tshirts', 'pants', 'dresses', 'handbags'];
categories.forEach(category => {
  app.get(`/${category}`, async (req, res) => {
    try {
      const listings = await Listing.find({ category }).populate('user').sort({ createdAt: -1 });
      res.render('main', {
        title: `${category.charAt(0).toUpperCase() + category.slice(1)} Listings`,
        listings,
        user: req.session.user
      });
    } catch (err) {
      console.error(err);
      res.status(500).send('Error loading category listings');
    }
  });
});

app.get('/main', (req, res) => {
  res.redirect('/');
});

app.get('/register', (req, res) => {
  res.render('register', { title: 'Register' });
});

app.post('/register', async (req, res) => {
  const { username, email, password } = req.body;
  try {
    const user = await register(username, email, password);
    await startAuthenticatedSession(req, user);
    res.redirect(`/profile/${user.username}`);
  } catch (err) {
    res.render('register', { title: 'Register', error: err.message });
  }
});


//login implementation
app.get('/login', (req, res) => {
  res.render('login', { title: 'Login' });
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await login(username, password);
    await startAuthenticatedSession(req, user);
    res.redirect(`/profile/${user.username}`);
  } catch (err) {
    res.render('login', { title: 'Login', error: err.message });
  }
});


//user specific profile (uploads)
app.get('/profile/:username', async (req, res) => {
  const { username } = req.params;
  try {
    const user = await User.findOne({ username }).populate('listings');
    if (!user) return res.status(404).send('User not found');
    res.render('profile', {
      title: `${user.username}'s Profile`,
      userProfile: user,
      listings: user.listings,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading profile');
  }
});


//all users for testing in json format
app.get('/users', async (req, res) => {
  try {
    const users = await User.find({}, 'username'); 
    res.json(users);
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).send('Server error');
  }
});


//all listings for testing in json format
app.get('/listings', async (req, res) => {
  try {
    const listings = await Listing.find().populate('user'); 
    res.json(listings); 
  } catch (err) {
    console.error('Error fetching listings:', err);
    res.status(500).send('Server error');
  }
});

app.get('/listing/new', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  res.render('new-listing', { title: 'Create New Listing', categories });
});


//listing page 
app.get('/listing/:id', async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id).populate('user');

    if (!listing) {
      return res.status(404).send('Listing not found');
    }

    res.render('view-listing', {
      title: listing.title,
      listing,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading listing');
  }
});

//edit listing
hbs.registerHelper('eq', function (a, b) {
  return a.toString() === b.toString();
});


app.get('/listing/edit/:id', async (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  const listing = await Listing.findById(req.params.id);
  if (!listing || listing.user.toString() !== req.session.user._id.toString()) {
    return res.status(403).send('Not authorized to edit this listing');
  }

  res.render('edit-listing', {
    title: 'Edit Listing',
    listing,
    user: req.session.user
  });
});


app.post('/listing/edit/:id', upload.single('imageFile'), async (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  const listing = await Listing.findById(req.params.id);
  if (!listing || listing.user.toString() !== req.session.user._id.toString()) {
    return res.status(403).send('Not authorized');
  }

  listing.title = req.body.title;
  listing.priceEstimate = req.body.priceEstimate;
  listing.description = req.body.description;
  listing.category = req.body.category;

  if (req.file) {
    listing.imageUrl = `/uploads/${req.file.filename}`;
  }

  await listing.save();
  res.redirect(`/listing/${listing._id}`);
});




// delete listing w AJAX
app.post('/listing/delete/:id', async (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  const listingId = req.params.id;

  try {
    const listing = await Listing.findById(listingId);

    if (!listing || listing.user.toString() !== req.session.user._id.toString()) {
      return res.status(403).send('Not authorized to delete this listing');
    }
    await Listing.findByIdAndDelete(listingId);
    await User.findByIdAndUpdate(req.session.user._id, {
      $pull: { listings: listingId }
    });

    res.redirect(`/profile/${req.session.user.username}`);
  } catch (err) {
    console.error('Delete failed:', err);
    res.status(500).send('Could not delete listing');
  }
});





//img file
app.post('/listing/new', upload.single('imageFile'), async (req, res) => {
  try {
    if (!req.session.user) return res.redirect('/login');

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const listing = new Listing({
      user: req.session.user._id,
      title: req.body.title,
      imageUrl,
      priceEstimate: req.body.priceEstimate,
      description: req.body.description,
      category: req.body.category
    });

    await listing.save();

    await User.findByIdAndUpdate(req.session.user._id, {
      $push: { listings: listing._id }
    });

    res.redirect(`/profile/${req.session.user.username}`);
  } catch (err) {
    console.error(err);
    res.status(500).send('Failed to create listing');
  }
});

app.get('/logout', async (req, res) => {
  await endAuthenticatedSession(req);
  res.redirect('/');
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
