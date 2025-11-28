const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

const testUser = {
    username: `testuser_${Date.now()}`,
    password: 'password123',
    role: 'student'
};

const runTest = async () => {
    try {
        // 1. Register the user
        console.log(`Attempting to register user: ${testUser.username}`);
        const registerResponse = await axios.post(`${BASE_URL}/auth/api-register`, testUser);
        console.log('Registration successful:', registerResponse.data);

        // 2. Login with the new user
        console.log(`\nAttempting to log in as: ${testUser.username}`);
        const loginResponse = await axios.post(`${BASE_URL}/auth/api-login`, {
            username: testUser.username,
            password: testUser.password
        });
        console.log('Login successful:', loginResponse.data);
        console.log('\n--- TEST PASSED ---');

    } catch (error) {
        console.error('\n--- TEST FAILED ---');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', error.response.data);
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
};

runTest();