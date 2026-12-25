import "./style.css";
export const metadata = {
  title: "Vistora | Everyday essentials",
  description: "Explore technology, fashion and home essentials at Vistora.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
