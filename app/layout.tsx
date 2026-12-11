import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SwRegister } from "@/components/sw-register";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ROOM — Everyone captures. ROOM creates.", template: "%s · ROOM" },
  description:
    "Create a room, share a link or QR code, and collect everyone's videos in one place. No sign-up needed.",
  applicationName: "ROOM",
  appleWebApp: { capable: true, title: "ROOM", statusBarStyle: "black-translucent" },
  openGraph: {
    title: "ROOM — Everyone captures. ROOM creates.",
    description: "One shared room for everyone's videos. No sign-up.",
    images: ["/og.jpg"],
    type: "website",
  },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e0813",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
