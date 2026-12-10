import { expect } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import Role from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

const testPassword = 'a-test-password';

export const signIn = async (roleName = 'customer') => {
    const account = {
        name: `${roleName} Test User`,
        username: `${roleName}-test-user`,
        email: `${roleName}@users-api.test`,
        password: testPassword
    };

    const registration = await request(app)
        .post('/register')
        .type('form')
        .send(account);
    expect(registration.status).toBe(302);

    if (roleName === 'admin') {
        const adminRole = await Role.findOne({ name: 'admin' });
        await User.updateOne(
            { email: account.email },
            { $set: { role: adminRole._id } }
        );
    }

    const browser = request.agent(app);
    const login = await browser
        .post('/login')
        .type('form')
        .send({ email: account.email, password: testPassword });
    expect(login.status).toBe(302);

    const user = await User.findOne({ email: account.email });
    return { browser, user };
};

export const saveUser = async ({
    name,
    username,
    email,
    roleName = 'customer'
}) => {
    const role = await Role.findOne({ name: roleName });
    return User.create({
        name,
        username,
        email,
        passwordHash: `private-hash-${username}`,
        role: role._id
    });
};
