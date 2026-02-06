import { Server, Socket } from "socket.io";
import { pool } from "./db";

// Track online users: Map<username, socketId>
const onlineUsers = new Map<string, string>();

export const initSocket = (io: Server) => {
  io.on("connection", (socket: Socket) => {
    
    // ================= JOIN ROOM =================
    socket.on("join_room", async ({ username, roomId }) => {
      try {
        if (!username || !roomId) return;

        socket.data.username = username;
        socket.data.roomId = roomId;
        onlineUsers.set(username, socket.id);

        socket.join(roomId);

        // Notify others in room that user is online
        io.to(roomId).emit("user_status", { username, status: "online" });

        // LOAD HISTORY (Including is_read status)
        const history = await pool.query(
          `SELECT id, username, message_text, created_at, is_read 
           FROM chat_app 
           WHERE row_type = 'message' AND room_id = $1 
           ORDER BY created_at ASC`,
          [roomId]
        );

        socket.emit("chat_history", history.rows);
      } catch (error) {
        console.error("join_room error:", error);
      }
    });

    // ================= SEND MESSAGE =================
    socket.on("send_message", async (text: string) => {
      try {
        const { username, roomId } = socket.data;
        if (!username || !roomId) return;

        const result = await pool.query(
          `INSERT INTO chat_app (row_type, username, room_id, message_text, is_read)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, username, message_text, created_at, is_read`,
          ["message", username, roomId, text, false]
        );

        io.to(roomId).emit("receive_message", result.rows[0]);
      } catch (error) {
        console.error("send_message error:", error);
      }
    });

    // ================= READ RECEIPTS =================
    socket.on("mark_read", async ({ messageIds, roomId }) => {
      try {
        if (!messageIds.length) return;
        await pool.query(
          "UPDATE chat_app SET is_read = true WHERE id = ANY($1)",
          [messageIds]
        );
        // Notify the room so the sender sees the blue ticks
        io.to(roomId).emit("messages_read", { messageIds });
      } catch (error) {
        console.error("Read receipt error:", error);
      }
    });

    // ================= TYPING =================
    socket.on("typing", (status: boolean) => {
      const { username, roomId } = socket.data;
      if (username && roomId) {
        socket.to(roomId).emit("typing", { username, status });
      }
    });

    // ================= DISCONNECT =================
    socket.on("disconnect", () => {
      const { username, roomId } = socket.data;
      if (username) {
        onlineUsers.delete(username);
        io.to(roomId).emit("user_status", { username, status: "offline" });
      }
    });
  });
};