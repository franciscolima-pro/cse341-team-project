import mongoose from 'mongoose';
import Role from '../models/schemas/roles.js';
import User from '../models/schemas/users.js';

const allowedQueryParameters = ['page', 'limit', 'role', 'search'];
const editableUserFields = ['name', 'username', 'email', 'role'];

const parsePositiveInteger = (value, defaultValue, maximum = Number.MAX_SAFE_INTEGER) => {
    if (value === undefined) {
        return defaultValue;
    }

    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const number = Number(value);
    return Number.isSafeInteger(number) && number <= maximum ? number : null;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toPublicUser = (user) => ({
    id: user._id.toString(),
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role?.name ?? null
});

const getAllUsers = async (req, res) => {
    const invalidParameter = Object.keys(req.query).find(
        (parameter) => !allowedQueryParameters.includes(parameter)
    );

    if (invalidParameter) {
        return res.status(400).json({
            error: `Invalid query parameter: ${invalidParameter}`
        });
    }

    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, 10, 50);
    const { role, search } = req.query;

    if (page === null || limit === null) {
        return res.status(400).json({
            error: 'Page must be positive and limit must be between 1 and 50.'
        });
    }

    if (role !== undefined && !['admin', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Role must be admin or customer.' });
    }

    if (
        search !== undefined &&
        (typeof search !== 'string' || !search.trim() || search.length > 100)
    ) {
        return res.status(400).json({ error: 'Search must contain 1 to 100 characters.' });
    }

    const filter = {};

    if (role) {
        const roleDocument = await Role.findOne({ name: role }).select('_id').lean();
        filter.role = roleDocument?._id;
    }

    if (search) {
        const searchExpression = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [
            { name: searchExpression },
            { username: searchExpression },
            { email: searchExpression }
        ];
    }

    const [users, totalItems] = await Promise.all([
        User.find(filter)
            .populate('role', 'name')
            .sort({ name: 1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        User.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return res.status(200).json({
        data: users.map(toPublicUser),
        query: {
            page,
            limit,
            role: role ?? null,
            search: search?.trim() ?? null
        },
        pagination: {
            page,
            limit,
            totalItems,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1 && totalItems > 0
        }
    });
};

const getUserById = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const user = await User.findById(req.params.id)
        .populate('role', 'name')
        .lean();

    if (!user) {
        return res.status(404).json({ error: 'User not found.' });
    }

    if (req.user.role !== 'admin' && req.user.id !== user._id.toString()) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    return res.status(200).json(toPublicUser(user));
};

const updateUser = async (req, res) => {
    const invalidField = Object.keys(req.body ?? {}).find(
        (field) => !editableUserFields.includes(field)
    );

    if (invalidField) {
        return res.status(400).json({ error: `Cannot update field: ${invalidField}` });
    }

    const fields = Object.keys(req.body ?? {});

    if (fields.length === 0) {
        return res.status(400).json({ error: 'At least one user field is required.' });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const updates = { ...req.body };

    for (const field of ['name', 'username', 'email']) {
        if (updates[field] !== undefined) {
            if (typeof updates[field] !== 'string' || !updates[field].trim()) {
                return res.status(400).json({ error: `${field} must not be empty.` });
            }
            updates[field] = updates[field].trim();
        }
    }

    if (updates.role !== undefined) {
        if (typeof updates.role !== 'string') {
            return res.status(400).json({ error: 'Role must be admin or customer.' });
        }

        const roleDocument = await Role.findOne({ name: updates.role }).select('_id');
        if (!roleDocument) {
            return res.status(400).json({ error: 'Role must be admin or customer.' });
        }
        updates.role = roleDocument._id;
    }

    try {
        const user = await User.findByIdAndUpdate(req.params.id, updates, {
            returnDocument: 'after',
            runValidators: true
        })
            .populate('role', 'name')
            .lean();

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        return res.status(200).json(toPublicUser(user));
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                error: 'Email or username is already in use.'
            });
        }

        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: 'Invalid user details.' });
        }

        throw error;
    }
};

const deleteUser = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
        return res.status(404).json({ error: 'User not found.' });
    }

    return res.status(204).end();
};

export { deleteUser, getAllUsers, getUserById, updateUser };
