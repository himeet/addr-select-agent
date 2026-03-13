import { Navigate, Route, Routes } from "react-router-dom";
import AgentChatPage from "@/routes/AgentChatPage";
import HomePage from "@/routes/HomePage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/agents/:agentId" element={<AgentChatPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

