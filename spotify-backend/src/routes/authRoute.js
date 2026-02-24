import express from 'express';
import { register, login } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const authRouter = express.Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.get('/me', authenticate, async (req, res) => {
    res.json({ 
        success: true, 
        user: { 
            id: req.user._id, 
            name: req.user.name, 
            email: req.user.email, 
            isAdmin: req.user.isAdmin || false 
        } 
    });
});

export default authRouter;
