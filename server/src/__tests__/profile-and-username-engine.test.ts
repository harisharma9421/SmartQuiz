import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { UsernameTrieIndex } from '../modules/users/username-engine.js';
import { UsersService } from '../modules/users/users.service.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('UsernameTrieIndex, Profile Extended Fields & Cloudinary Signing', () => {
  it('supports O(1) exact lookup, O(L) prefix counting/search, and clean removal', () => {
    const trie = new UsernameTrieIndex();
    trie.insert('alex');
    trie.insert('alex_dev');
    trie.insert('alex_rivera');
    trie.insert('alice');

    expect(trie.size).toBe(4);
    expect(trie.has('ALEX_DEV')).toBe(true);
    expect(trie.has('nobody')).toBe(false);
    expect(trie.countWithPrefix('alex')).toBe(3);
    expect(trie.findByPrefix('alex')).toEqual(['alex', 'alex_dev', 'alex_rivera']);

    expect(trie.remove('alex_dev')).toBe(true);
    expect(trie.size).toBe(3);
    expect(trie.countWithPrefix('alex')).toBe(2);
    expect(trie.findByPrefix('alex')).toEqual(['alex', 'alex_rivera']);
  });

  it('checks username availability with single-batch candidate verification and updates profile fields', async () => {
    const deps = createInMemoryTestDeps();
    const findBatchSpy = vi.spyOn(deps.authRepo, 'findExistingUsernames');
    const app = createApp(deps);

    const userA = await request(app).post('/api/v1/auth/register').send({
      email: 'alex@quizpulse.dev',
      username: 'alex_dev',
      displayName: 'Alex Rivera',
      password: 'Password123',
      role: 'STUDENT',
    });
    expect(userA.status).toBe(201);

    const userB = await request(app).post('/api/v1/auth/register').send({
      email: 'sam@quizpulse.dev',
      username: 'sam_k',
      displayName: 'Sam Patel',
      password: 'Password123',
      role: 'STUDENT',
    });
    expect(userB.status).toBe(201);
    const samToken = userB.body.data.accessToken as string;

    findBatchSpy.mockClear();
    const availRes = await request(app)
      .get('/api/v1/users/username-availability')
      .set('Authorization', `Bearer ${samToken}`)
      .query({ username: 'alex_dev', fullName: 'Sam Patel', country: 'India' });

    expect(availRes.status).toBe(200);
    expect(availRes.body.data.available).toBe(false);
    expect(availRes.body.data.suggestions.length).toBeGreaterThanOrEqual(3);
    expect(availRes.body.data.suggestions).not.toContain('alex_dev');
    // Batch query executes once instead of N+1 sequential checks
    expect(findBatchSpy).toHaveBeenCalledTimes(1);

    // Own current username counts as available
    const ownRes = await request(app)
      .get('/api/v1/users/username-availability')
      .set('Authorization', `Bearer ${samToken}`)
      .query({ username: 'sam_k' });
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.data.available).toBe(true);
    expect(ownRes.body.data.isCurrent).toBe(true);

    // Submitting a taken username fails with 409 + recommendations
    const conflictPatch = await request(app)
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${samToken}`)
      .send({ username: 'alex_dev' });
    expect(conflictPatch.status).toBe(409);
    expect(
      conflictPatch.body.error.details.some(
        (d: { path?: string; message: string }) => d.path === 'usernameSuggestion',
      ),
    ).toBe(true);

    // Updating all extended profile fields + available suggested username succeeds
    const suggestedUsername = availRes.body.data.suggestions[0] as string;
    const updatedRes = await request(app)
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${samToken}`)
      .send({
        displayName: 'Samir Patel',
        username: suggestedUsername,
        country: 'India',
        age: 23,
        educationStatus: 'GRADUATE',
        gender: 'MALE',
        quote: 'Stay curious, build things that scale.',
        bio: 'Systems engineer learning real-time architectures.',
        avatarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
        preferences: { theme: 'dark', soundFx: true },
      });

    expect(updatedRes.status).toBe(200);
    expect(updatedRes.body.data).toMatchObject({
      displayName: 'Samir Patel',
      username: suggestedUsername,
      country: 'India',
      age: 23,
      educationStatus: 'GRADUATE',
      gender: 'MALE',
      quote: 'Stay curious, build things that scale.',
      avatarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
      preferences: { theme: 'dark', soundFx: true },
    });

    // Old username should now be freed cleanly in the Trie & DB
    const oldReleased = await request(app)
      .get('/api/v1/users/username-availability')
      .query({ username: 'sam_k' });
    expect(oldReleased.status).toBe(200);
    expect(oldReleased.body.data.available).toBe(true);
  });

  it('computes valid Cloudinary Upload API SHA-1 signature server-side without exposing apiSecret', () => {
    const deps = createInMemoryTestDeps();
    const service = new UsersService(deps.authRepo, undefined, {
      cloudName: 'test_cloud',
      apiKey: '1234567890',
      apiSecret: 'super_secret_key',
    });

    const payload = service.createAvatarUploadSignature('user-uuid-42');
    expect(payload.uploadUrl).toBe('https://api.cloudinary.com/v1_1/test_cloud/image/upload');
    expect(payload.apiKey).toBe('1234567890');
    expect(payload.folder).toBe('quizpulse/avatars');
    expect(payload.publicId).toBe('avatar_user-uuid-42');
    expect(payload.overwrite).toBe(true);

    const expectedSig = crypto
      .createHash('sha1')
      .update(
        `folder=quizpulse/avatars&overwrite=true&public_id=avatar_user-uuid-42&timestamp=${payload.timestamp}super_secret_key`,
      )
      .digest('hex');
    expect(payload.signature).toBe(expectedSig);
    expect(JSON.stringify(payload)).not.toContain('super_secret_key');
  });
});
