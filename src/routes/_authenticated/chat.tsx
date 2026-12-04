import { createFileRoute } from "@tanstack/react-router";
import { ChatPage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Chat privado — Connect Hearts" },
      { name: "description", content: "Conversación privada de la pareja." },
      { property: "og:title", content: "Chat privado — Connect Hearts" },
      { property: "og:description", content: "Conversación privada de la pareja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ChatPage,
});
