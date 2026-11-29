// Local development uses your laptop. Any other address uses the live backend.
export const API_URL =
  typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:5000'
    : 'https://mr-hungry-backend.onrender.com';