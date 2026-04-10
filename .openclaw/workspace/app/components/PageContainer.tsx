import NavBar from "./NavBar";
import Footer from "./Footer";

interface PageContainerProps {
  children: React.ReactNode;
  activePage?: string;
}

export default function PageContainer({
  children,
  activePage,
}: PageContainerProps) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      <NavBar activePage={activePage} />
      {children}
      <Footer />
    </main>
  );
}
