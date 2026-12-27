import "./globals.css";
import { Montserrat } from "next/font/google";
import Shell from "@/components/Shell";
const font = Montserrat({ subsets: ["latin"] });
export const metadata = { title: "Social Desk | Canvas Digital" };
export const viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className={font.className}><Shell>{children}</Shell></body></html>;
}
