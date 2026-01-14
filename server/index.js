import express from "express";
import http from "http";
import path from "path";
import { Server } from "socket.io";
import { fileURLToPath } from "url";

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const rooms = {};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static("./public"));
app.use(express.static(path.join(__dirname, "./public")));

app.get("/config.js", (req, res) => {
  res.type("application/javascript").send(`
    window.APP_CONFIG = {
      TURN_URL: "turn:${process.env.PUBLIC_IP}:3478",
      TURN_USER: "${process.env.TURN_USER}",
      TURN_PASS: "${process.env.TURN_PASS}"
    }
  `);
});

io.on("connection", (socket) => {
  socket.on("join", ({ room, nickname }) => {
    if (!rooms[room]) rooms[room] = {};

    rooms[room][socket.id] = { nickname };
    socket.join(room);

    // envia lista completa para quem entrou
    io.to(room).emit("user-list", rooms[room]);

    // avisa que entrou alguém
    socket.to(room).emit("user-joined", {
      id: socket.id,
      nickname,
    });
  });

  socket.on("signal", ({ to, data }) => {
    io.to(to).emit("signal", { from: socket.id, data });
  });

  socket.on("leave", (room) => {
    if (rooms[room]?.[socket.id]) {
      delete rooms[room][socket.id];
      socket.leave(room);
      if (Object.keys(rooms[room]).length === 0) {
        return;
      }
      io.to(room).emit("user-list", rooms[room]);
    }
  });

  socket.on("disconnect", () => {
    for (const room in rooms) {
      if (rooms[room][socket.id]) {
        delete rooms[room][socket.id];
        if (Object.keys(rooms[room]).length === 0) {
          return;
        }
        io.to(room).emit("user-list", rooms[room]);
      }
    }
  });
});

server.listen(3000, () => console.log("Signaling on 3000"));
