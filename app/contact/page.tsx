import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageCircle } from "lucide-react";
import BrandLogo from "@/components/brand-logo";
import ContactForm from "@/components/contact-form";
import LocalizedContent from "@/components/localized-content";
import { siteUrl } from "@/lib/seo";
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from "@/lib/support";

const title = "Hubungi Kami | MU-Komik";
const description = "Kirim pesan atau pertanyaan kepada tim MU-Komik.";
const canonical = new URL("/contact", siteUrl).toString();
export const metadata: Metadata = { title, description, alternates: { canonical }, openGraph: { title, description, url: canonical } };

export default function ContactPage() {
  return (
    <main className="manifesto-page contact-page">
      <nav className="manifesto-nav">
        <BrandLogo linked showName />
        <Link href="/" className="manifesto-back"><ArrowLeft size={16} /> <LocalizedContent>Beranda</LocalizedContent></Link>
      </nav>
      <header className="terms-hero contact-hero">
        <p className="manifesto-eyebrow">MU-KOMIK</p>
        <h1><LocalizedContent>Hubungi</LocalizedContent> <em><LocalizedContent>Kami</LocalizedContent></em></h1>
        <p className="terms-lead"><LocalizedContent>Ada pertanyaan, masukan, atau kendala?</LocalizedContent> <LocalizedContent>Kirim pesan kepada tim MU-Komik.</LocalizedContent></p>
      </header>
      <section className="contact-support" aria-labelledby="contact-support-title">
        <div>
          <p className="manifesto-eyebrow">WHATSAPP SUPPORT</p>
          <h2 id="contact-support-title"><LocalizedContent>Butuh jawaban cepat?</LocalizedContent></h2>
          <p>
            <LocalizedContent>Hubungi tim MU-Komik lewat WhatsApp di</LocalizedContent>{" "}
            <strong>{SUPPORT_WHATSAPP_DISPLAY}</strong>.
          </p>
        </div>
        <a className="reader-primary-button" href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> <LocalizedContent>Chat WhatsApp</LocalizedContent>
        </a>
      </section>
      <ContactForm />
    </main>
  );
}
