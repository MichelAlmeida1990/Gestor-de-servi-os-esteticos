
import Link from 'next/link';
import { CalendarCheck, Clock, DollarSign, Scissors, Sparkles, X, Check, ArrowRight, MessageCircle } from 'lucide-react';

const DEMO = 'https://usegonails.netlify.app/agendar/studio-bella-demo';
const INSTA = 'https://www.instagram.com/usegonails/';

const comparison = [
  ['Cliente marca sozinha pelo link, a qualquer hora', 'Cliente espera você responder no WhatsApp'],
  ['Horário livre de verdade, sem choque de agenda', 'Caderno rasurado, horário duplicado'],
  ['Comissão de cada profissional calculada sozinha', 'Calculadora e discussão no fim do mês'],
  ['Financeiro do salão num painel só', 'Anotação solta, ninguém sabe quanto entrou'],
  ['Folga, almoço e feriado bloqueados na agenda', 'Cliente marca justo no seu dia de folga'],
];

const faq = [
  ['Posso testar antes de pagar?', 'Pode. A demo é pública: abra o link, escolha um serviço e um horário e veja como sua cliente agenda. Sem cartão, sem cadastro.'],
  ['Quanto custa, sem letra miúda?', 'Essencial R$ 169,90/mês e Pro R$ 249,90/mês. Setup grátis pros 3 primeiros salões. Sem taxa por agendamento.'],
  ['Serve só pra esmalteria?', 'Não. GoNails é pra beleza em geral: esmalteria, lash, maquiadora, sobrancelha e salão.'],
  ['Preciso instalar alguma coisa?', 'Não. Funciona no celular pelo link. Sua cliente agenda sozinha e você vê tudo no painel.'],
  ['E se eu quiser sair?', 'Seus dados são seus. Sem fidelidade escondida: você cancela quando quiser.'],
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#fff7f9] text-zinc-900">
      <header className="sticky top-0 z-50 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 font-black text-2xl"><span className="grid h-9 w-9 place-items-center rounded-xl bg-pink-600 text-white"><Sparkles className="h-5 w-5"/></span>Go<span className="text-pink-600 -ml-2">Nails</span></div>
          <nav className="hidden md:flex gap-6 text-sm font-medium"><a href="#comparacao">Caderno x GoNails</a><a href="#preco">Preço</a><a href="#faq">Dúvidas</a></nav>
          <div className="flex gap-2"><Link href="/login" className="rounded-full border px-4 py-2 text-sm font-semibold">Entrar</Link><a href={DEMO} className="rounded-full bg-pink-600 px-4 py-2 text-sm font-bold text-white">Ver demo</a></div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-16 text-center">
        <p className="mx-auto w-fit rounded-full bg-pink-100 px-4 py-1 text-sm font-bold text-pink-700">Agenda online pra beleza 💅</p>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl md:text-6xl font-black leading-tight">Sua cliente agenda sozinha. Você só atende.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-600">Sem ida e volta no WhatsApp pra achar horário. Ela abre seu link, escolhe serviço e horário livre de verdade e marca em menos de 1 minuto — mesmo com o salão fechado.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href={DEMO} className="rounded-full bg-pink-600 px-7 py-3.5 font-bold text-white shadow-lg">Testar a demo agora <ArrowRight className="inline h-4 w-4"/></a>
          <a href="#preco" className="rounded-full border-2 border-pink-600 px-7 py-3.5 font-bold text-pink-700">Ver preço aberto</a>
        </div>
        <p className="mt-4 text-sm text-zinc-500">Demo pública, sem cartão. A partir de <b>R$ 169,90/mês</b> · setup grátis pros 3 primeiros</p>
        <div className="mx-auto mt-12 grid max-w-4xl gap-4 md:grid-cols-3 text-left">
          {[[CalendarCheck,'Agenda que se preenche','Link compartilhável na bio e no WhatsApp.'],[DollarSign,'Comissão sem calculadora','Cada profissional, calculada automática.'],[Clock,'Seu horário, suas regras','Folga, almoço e domingo do seu jeito.']].map(([Icon,t,d]:any)=>(
            <div key={t} className="rounded-3xl bg-white p-6 shadow-sm border"><Icon className="h-8 w-8 text-pink-600"/><h3 className="mt-3 font-bold text-lg">{t}</h3><p className="text-zinc-600">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="comparacao" className="bg-white py-16"><div className="mx-auto max-w-4xl px-4">
        <h2 className="text-center text-3xl md:text-4xl font-black">Caderno de agenda <span className="text-pink-600">x GoNails</span></h2>
        <div className="mt-10 overflow-hidden rounded-3xl border">
          {comparison.map(([good,bad])=>(
            <div key={good} className="grid md:grid-cols-2 border-b last:border-0">
              <div className="flex gap-3 bg-pink-50 p-5 font-medium"><Check className="mt-0.5 h-5 w-5 shrink-0 text-pink-600"/>{good}</div>
              <div className="flex gap-3 p-5 text-zinc-500"><X className="mt-0.5 h-5 w-5 shrink-0 text-zinc-400"/>{bad}</div>
            </div>
          ))}
        </div>
      </div></section>

      <section id="preco" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-3xl md:text-4xl font-black">Quanto custa? Sem mistério.</h2>
        <p className="mt-3 text-center text-zinc-600">Setup grátis pros 3 primeiros salões. Sem taxa por agendamento.</p>
        <div className="mx-auto mt-10 grid max-w-3xl gap-6 md:grid-cols-2">
          <div className="rounded-3xl border bg-white p-8"><h3 className="font-bold text-xl">Essencial</h3><p className="mt-4 text-4xl font-black">R$ 169,90<span className="text-base font-medium text-zinc-500">/mês</span></p><ul className="mt-6 space-y-2 text-zinc-700"><li>✓ Agenda online com link próprio</li><li>✓ Clientes, serviços e horários</li><li>✓ Painel do dia no celular</li></ul><a href={DEMO} className="mt-8 block rounded-full border-2 border-pink-600 py-3 text-center font-bold text-pink-700">Ver na demo</a></div>
          <div className="rounded-3xl bg-zinc-900 p-8 text-white shadow-xl"><p className="w-fit rounded-full bg-pink-600 px-3 py-1 text-xs font-bold">MAIS COMPLETO</p><h3 className="mt-3 font-bold text-xl">Pro</h3><p className="mt-4 text-4xl font-black">R$ 249,90<span className="text-base font-medium text-zinc-400">/mês</span></p><ul className="mt-6 space-y-2 text-zinc-200"><li>✓ Tudo do Essencial</li><li>✓ Comissão automática por profissional</li><li>✓ Financeiro e relatórios</li></ul><a href={DEMO} className="mt-8 block rounded-full bg-pink-600 py-3 text-center font-bold">Testar a demo</a></div>
        </div>
      </section>

      <section id="faq" className="bg-white py-16"><div className="mx-auto max-w-3xl px-4">
        <h2 className="text-center text-3xl font-black">Dúvidas de quem tem salão</h2>
        <div className="mt-8 space-y-3">{faq.map(([q,a])=>(<details key={q} className="rounded-2xl border p-5"><summary className="cursor-pointer font-bold">{q}</summary><p className="mt-2 text-zinc-600">{a}</p></details>))}</div>
      </div></section>

      <section className="mx-auto max-w-4xl px-4 py-16 text-center">
        <Scissors className="mx-auto h-10 w-10 text-pink-600"/>
        <h2 className="mt-4 text-3xl md:text-4xl font-black">Abre a demo e agenda como se fosse sua cliente.</h2>
        <p className="mt-3 text-zinc-600">Se fizer sentido pro seu salão, chama a gente. Suporte todo dia, 9h às 18h.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href={DEMO} className="rounded-full bg-pink-600 px-7 py-3.5 font-bold text-white">Abrir demo pública</a>
          <a href={INSTA} className="rounded-full border px-7 py-3.5 font-bold"><MessageCircle className="inline h-4 w-4"/> Chamar no @usegonails</a>
        </div>
      </section>
      <footer className="border-t py-8 text-center text-sm text-zinc-500">GoNails — agenda online pra beleza · <a className="underline" href={INSTA}>@usegonails</a></footer>
    </div>
  );
}
