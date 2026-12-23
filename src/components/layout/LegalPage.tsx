import { Footer } from './Footer';
import { Header } from './Header';

export function LegalPage({ title, sections }: { title: string; sections: [string, string[]][] }) {
  return (
    <>
      <Header />
      <main className="bg-white">
        <article className="max-w-3xl mx-auto px-4 py-16 text-gray-800">
          <h1 className="text-4xl font-bold text-black mb-8">{title}</h1>
          {sections.map(([heading, paragraphs]) => (
            <section key={heading} className="mb-8 space-y-3">
              <h2 className="text-xl font-semibold text-black">{heading}</h2>
              {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
        </article>
      </main>
      <Footer />
    </>
  );
}
