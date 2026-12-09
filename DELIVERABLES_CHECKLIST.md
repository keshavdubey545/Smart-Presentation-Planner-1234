# Manual Deliverables Checklist

These final submission items must be completed by the project owner after deployment:

- [ ] **Live Public URL (Render)**: Deploy using `npm install && npm run build` and `npm start`, then record the live URL in `README.md`.
- [ ] **Capture Screenshot 1 (Presentation Setup)**: Log in via the Demo switcher as **Alex Morgan** and capture a screenshot of Presentation Setup showing the form and seeded presentation cards.
- [ ] **Capture Screenshot 2 (Export Preview)**: Open a populated presentation, navigate to **Export**, and capture a screenshot of the printable handout with cumulative timestamps and speaker notes.
- [ ] **Record Short Demo Video (Zero-Minute Rejection)**:
  1. Start on the signed-out Welcome / Login screen and click **Alex Morgan** in the **Demo user switcher**.
  2. In Presentation Setup, enter a valid topic and audience, enter `0` in Duration (minutes), and click **Create presentation plan**.
  3. Show the inline error `"Duration must be a whole number from 1 to 240 minutes."` and confirm the presentation count stays unchanged.
  4. Change Duration to `5` and submit to show successful creation (`201`) and transition into Outline Editor.
  5. *(Optional)* Switch to **Priya Shah** and navigate to Alex's presentation URL to show the server-enforced HTTP `403` **Access denied** screen.
- [ ] **Document Active AI Mode**: Note whether `GEMINI_API_KEY` was configured (`Live AI (Gemini)`) or unset (`Mock suggestion - not from a live AI`) during your live walkthrough.
