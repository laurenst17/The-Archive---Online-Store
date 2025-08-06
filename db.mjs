// db.mjs
import mongoose from 'mongoose';

const Schema = mongoose.Schema;

// user Schema
const userSchema = new Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  listings: [{ type: Schema.Types.ObjectId, ref: 'Listing' }],   // make multiple lisitings
  createdAt: { type: Date, default: Date.now }
});


//listing schema
const listingSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  imageUrl: { type: String, required: true },
  priceEstimate: { type: Number },
  description: { type: String },
  category: { type: String, enum: ['tshirts', 'pants', 'dresses', 'handbags'], required: true },
  priceHistories: [
    {
      soldPrice: { type: Number },
      soldAt: { type: Date }
    } 
      // array of price history objects for the listing
      // unimplemented rn
  ],
  createdAt: { type: Date, default: Date.now }
  
});

export const User = mongoose.model('User', userSchema);
export const Listing = mongoose.model('Listing', listingSchema);
