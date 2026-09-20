const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
// Serve SDK bundle from packages/web-sdk/dist if needed
app.use('/sdk', express.static(path.join(__dirname, '../../packages/web-sdk/dist')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🌐 Demo Customer Website running at http://localhost:${PORT}`);
});
