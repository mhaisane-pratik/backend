import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { initSocket } from "./socket";

dotenv.config();

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" }
});

initSocket(io);

server.listen(process.env.PORT, () => {
  console.log("Server running on port", process.env.PORT);
});
