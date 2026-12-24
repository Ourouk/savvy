import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Savvy | Savannah’s shopping tracker", description: "Compare prices and plan purchases."
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
