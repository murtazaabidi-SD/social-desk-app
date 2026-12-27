import "./globals.css";
import Shell from "@/components/Shell";
export const metadata = { title: "Social Desk" };
export const viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
