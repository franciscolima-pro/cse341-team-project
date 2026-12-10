import { Router } from 'express';
import {
    deleteUser,
    getAllUsers,
    getUserById,
    updateUser
} from '../controllers/users.js';
import { requireApiLogin, requireApiRole } from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /api/users:
 *   get:
 *     summary: Get a paginated list of users (administrators only)
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [admin, customer]
 *       - in: query
 *         name: search
 *         description: Case-insensitive search across names, usernames, and emails.
 *         schema:
 *           type: string
 *           maxLength: 100
 *     responses:
 *       200:
 *         description: A page of public user details and pagination metadata
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Administrator access required
 *       400:
 *         description: Invalid query parameter
 */
router.get('/', requireApiRole('admin'), getAllUsers);

/**
 * @swagger
 * /api/users/{id}:
 *   get:
 *     summary: Get the signed-in user's details or any user's details as an administrator
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Public user details
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Users can only view their own details
 *       404:
 *         description: User not found
 */
router.get('/:id', requireApiLogin, getUserById);

/**
 * @swagger
 * /api/users/{id}:
 *   patch:
 *     summary: Update a user's name, username, email, or role (administrators only)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Updated public user details
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Administrator access required
 *       404:
 *         description: User not found
 */
router.patch('/:id', requireApiRole('admin'), updateUser);

/**
 * @swagger
 * /api/users/{id}:
 *   delete:
 *     summary: Delete a user (administrators only)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: User deleted
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Administrator access required
 *       404:
 *         description: User not found
 */
router.delete('/:id', requireApiRole('admin'), deleteUser);

export default router;
