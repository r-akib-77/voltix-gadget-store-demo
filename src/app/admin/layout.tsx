import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import "./admin.css";

const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-sans",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fira-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Admin — Voltix", template: "%s | Voltix Admin" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`admin-root ${firaSans.variable} ${firaCode.variable}`}>{children}</div>
  );
}
