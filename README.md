# SkillBridge – Learn Together, Teach Together
Peer-to-peer skill sharing: tutors, bookings, skill exchange, community, chat, AI roadmap/assistant, admin.

## Run (VS Code terminal)
```
npm install
cp .env.example .env     # Windows: copy .env.example .env
npm start                # open http://localhost:3000
```
Dev mode with auto-reload: `npm run dev`. Requires Node 18+.

## Demo logins
- Admin: admin@skillbridge.test / Admin@123
- Learner: aarav@demo.test / Demo@123 (also diya@demo.test, rohan@demo.test)

## AI
Works in demo mode without keys. Add `OPENAI_API_KEY` in `.env` for real answers (key stays server-side).

## Structure
- `server.js` – Express REST API, JWT auth, bcrypt, rate limits, role checks, double-booking prevention
- `public/index.html` – responsive SPA (hash routes, protected pages)
- `data.json` – auto-created seed data store (delete to reset)

## Test checklist
Sign up → login → filter tutors → book a slot, then try booking it again (blocked) → become a tutor → approve as admin →
exchange request (log in as diya/aarav) → community post → message → AI roadmap → open #/admin as non-admin (blocked).

## Deploy
Set `JWT_SECRET`, `PORT`, run `npm start` on Render/Railway/any Node host. Persistent disk needed for data.json, or move `db` to PostgreSQL/MongoDB.

## Not included yet
React/Tailwind/Framer rewrite, PostgreSQL/Mongo, Socket.IO, email, Cloudinary uploads, learning-resource library, reviews, gamification beyond XP, reschedule, forgot-password flow.
