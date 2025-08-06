import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const User = mongoose.model('User');



// from hw 5
const startAuthenticatedSession = (req, user) => {
  return new Promise((fulfill, reject) => {
    req.session.regenerate((err) => {
      if (!err) {
        req.session.user = user; 
        fulfill(user);
      } else {
        reject(err);
      }
    });
  });
};

const endAuthenticatedSession = req => {
  return new Promise((fulfill, reject) => {
    req.session.destroy(err => err ? reject(err) : fulfill(null));
  });
};

const register = async (username, email, password) => {
  if (!username || !password || username.length < 8 || password.length < 8) {
    throw { message: 'USERNAME PASSWORD TOO SHORT' };
  }

  const existingUser = await User.findOne({ username });
  if (existingUser) {
    throw { message: 'USERNAME ALREADY EXISTS' };
  }

  const salt = bcrypt.genSaltSync(10);
  const hashedPassword = bcrypt.hashSync(password, salt);

  const newUser = await User.create({
    username,
    email,
    passwordHash: hashedPassword

  });

  return newUser;
};

// Login logic
const login = async (username, password) => {
  const user = await User.findOne({ username });
  if (!user) {
    throw { message: 'USER NOT FOUND' };
  }

  const isMatch = bcrypt.compareSync(password, user.passwordHash);
  if (!isMatch) {
    throw { message: 'PASSWORDS DO NOT MATCH' };
  }

  return user;
};

export {
  startAuthenticatedSession,
  endAuthenticatedSession,
  register,
  login
};
