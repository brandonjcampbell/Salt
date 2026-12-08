# The room

The smallest multiplayer demonstration: a grid, one avatar per player, arrow keys to move, and everyone sees
everyone. All state is statements in the shared graph.

```
npm run server             # then open http://localhost:8787/?player=yourname, once per player
node server/game.mjs --memory    # no database
```

![The room, two players](img/room.jpg)

- A move is a new `Step` by the player, `AT` a `Cell`, that `UPDATES` their previous step. Where a player is now is
  their latest step; nothing is overwritten.
- The room's cells, vocabulary and rules are authored by `room` and published when the server starts. Players pull
  them like anything else.
- The rules have each player say hi to everyone they share a cell with. The game code decides nothing about that:
  the rules run in each client's salt, over the record.
- The server is the only thing that talks to Aura, so the password stays out of the browser. A move is drawn at once
  from the local graph, then pushed.

`npm run reset` wipes the shared world, starts a new epoch, and boots every connected player.
