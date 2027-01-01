# Bulwark Road

A top-down role-playing game for one to four players. Needs Node.js, nothing else to install.

Start it:

    node server.js

Then open http://localhost:8347. The server prints the address for friends on the same network.
Stop it with Ctrl+C. To use another port: `PORT=9000 node server.js`.

- `game/index.html`: the whole game. Edit it and refresh the browser.
- `server.js`: serves the game and passes each player's live state to the others.
- `net.js`: connects the game to the server.

Progress is saved in each player's browser, separately for each address, so keep using the same one.
There is no password: anyone who can reach the address can join.
