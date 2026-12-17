'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CalendarCheck, ChevronLeft, Clock, MapPin, Phone, Scissors, Sparkles, User,
} from 'lucide-react';

interface Salon { name: string; slug: string; phone: string | null; city: string | null; state: string | null; address: string | null }
interface Service { id: string; name: string; description: string | null; category: string; duration: number; price: number }
interface Professional { id: string; name: string; specialty: string | null; serviceIds: string[] }
interface Slot { startTime: string; professionalId: string }
interface Confirmation {
  startTime: string;
  service: { name: string; duration: number; price: number };
  professional: { name: string } | null;
  salon: { name: string };
}

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function nextDays(count: number): { date: string; label: string; weekday: string }[] {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
  const today = fmt.format(new Date());
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const dt = new Date(Date.UTC(y, m - 1, d + i, 12));
    return {
      date: dt.toISOString().slice(0, 10),
      label: dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
      weekday: dt.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''),
    };
  });
}

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export default function AgendarPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [salon, setSalon] = useState<Salon | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');

  const [step, setStep] = useState(1);
  const [service, setService] = useState<Service | null>(null);
  const [professionalId, setProfessionalId] = useState<string | null>(null); // null = qualquer
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const days = useMemo(() => nextDays(14), []);

  useEffect(() => {
    fetch(`${API_URL}/public/${slug}`)
      .then(async (res) => {
        if (res.status === 404) { setLoadState('not-found'); return; }
        if (!res.ok) throw new Error();
        const data = await res.json();
        setSalon(data.salon);
        setServices(data.services);
        setProfessionals(data.professionals);
        setLoadState('ready');
      })
      .catch(() => setLoadState('error'));
  }, [slug]);

  const eligibleProfessionals = useMemo(() => {
    if (!service) return professionals;
    const linked = professionals.filter((p) => p.serviceIds.includes(service.id));
    return linked.length > 0 ? linked : professionals;
  }, [service, professionals]);

  const loadSlots = useCallback(async (selectedDate: string) => {
    if (!service) return;
    setSlotsLoading(true);
    setSlot(null);
    try {
      const qs = new URLSearchParams({ serviceId: service.id, date: selectedDate });
      if (professionalId) qs.set('professionalId', professionalId);
      const res = await fetch(`${API_URL}/public/${slug}/availability?${qs}`);
      const data = await res.json();
      setSlots(res.ok ? data.slots : []);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, [service, professionalId, slug]);

  useEffect(() => {
    if (step === 3 && date) loadSlots(date);
  }, [step, date, loadSlots]);

  async function submit() {
    if (!service || !slot) return;
    if (name.trim().length < 2) { setFormError('Informe seu nome.'); return; }
    if (phone.replace(/\D/g, '').length < 10) { setFormError('Informe um telefone com DDD.'); return; }
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch(`${API_URL}/public/${slug}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: service.id,
          professionalId: professionalId || undefined,
          startTime: slot.startTime,
          clientName: name.trim(),
          clientPhone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Não foi possível agendar. Tente outro horário.');
        if (res.status === 409 && date) { setStep(3); loadSlots(date); }
        return;
      }
      setConfirmation(data.appointment);
    } catch {
      setFormError('Sem conexão no momento. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loadState === 'loading') {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-muted-foreground">Carregando o salão…</p>
      </main>
    );
  }

  if (loadState === 'not-found' || loadState === 'error') {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <CardTitle>{loadState === 'not-found' ? 'Salão não encontrado' : 'Algo deu errado'}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">
            {loadState === 'not-found'
              ? 'Confira se o link está certinho ou peça o link de agendamento direto pro salão.'
              : 'Não conseguimos carregar agora. Tente de novo em alguns instantes.'}
          </CardContent>
        </Card>
      </main>
    );
  }

  if (confirmation) {
    const when = new Date(confirmation.startTime).toLocaleString('pt-BR', {
      weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    });
    return (
      <main className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <CalendarCheck className="w-14 h-14 mx-auto text-primary" />
            <CardTitle className="text-2xl">Pedido de agendamento enviado!</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-left">
            <p><strong>{confirmation.service.name}</strong> · {money(confirmation.service.price)} · {confirmation.service.duration} min</p>
            {confirmation.professional && <p>Com <strong>{confirmation.professional.name}</strong></p>}
            <p className="capitalize">{when}</p>
            <p className="text-muted-foreground pt-2">
              O {confirmation.salon.name} vai confirmar seu horário. Se precisar remarcar,
              fale direto com o salão{salon?.phone ? ` pelo ${salon.phone}` : ''}.
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const categories = [...new Set(services.map((s) => s.category))];

  return (
    <main className="min-h-screen pb-10">
      <header className="bg-gradient-to-br from-primary via-secondary to-accent text-white p-6 rounded-b-3xl shadow-lg">
        <div className="max-w-xl mx-auto">
          <div className="flex items-center gap-2 text-white/80 text-sm">
            <Sparkles className="w-4 h-4" /> Agende seu horário
          </div>
          <h1 className="text-3xl font-bold mt-1">{salon?.name}</h1>
          {(salon?.address || salon?.city) && (
            <p className="flex items-center gap-1 text-white/85 text-sm mt-1">
              <MapPin className="w-4 h-4" />
              {[salon.address, salon.city, salon.state].filter(Boolean).join(' · ')}
            </p>
          )}
          {salon?.phone && (
            <p className="flex items-center gap-1 text-white/85 text-sm">
              <Phone className="w-4 h-4" /> {salon.phone}
            </p>
          )}
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 mt-6 space-y-4">
        <div className="flex items-center gap-2 text-sm">
          {['Serviço', 'Profissional', 'Horário', 'Seus dados'].map((label, i) => (
            <div key={label} className="flex items-center gap-2">
              <span className={`w-7 h-7 rounded-full flex items-center justify-center font-bold ${
                step > i + 1 ? 'bg-primary text-white' : step === i + 1 ? 'bg-accent text-white' : 'bg-muted text-muted-foreground'
              }`}>{i + 1}</span>
              <span className={step === i + 1 ? 'font-bold' : 'text-muted-foreground hidden sm:inline'}>{label}</span>
              {i < 3 && <span className="w-4 h-px bg-border" />}
            </div>
          ))}
        </div>

        {step > 1 && (
          <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
            <ChevronLeft className="w-4 h-4 mr-1" /> Voltar
          </Button>
        )}

        {step === 1 && (
          <section className="space-y-5">
            {services.length === 0 && (
              <Card><CardContent className="pt-6 text-muted-foreground">
                Este salão ainda não cadastrou serviços para agendamento online.
              </CardContent></Card>
            )}
            {categories.map((category) => (
              <div key={category}>
                <h2 className="font-bold text-lg mb-2 flex items-center gap-2">
                  <Scissors className="w-4 h-4" /> {category}
                </h2>
                <div className="space-y-2">
                  {services.filter((s) => s.category === category).map((s) => (
                    <button
                      key={s.id}
                      className="w-full text-left"
                      onClick={() => { setService(s); setProfessionalId(null); setStep(2); }}
                    >
                      <Card className="hover:border-primary transition-colors">
                        <CardContent className="pt-4 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold">{s.name}</p>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> {s.duration} min
                            </p>
                          </div>
                          <p className="font-bold text-primary whitespace-nowrap">{money(s.price)}</p>
                        </CardContent>
                      </Card>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {step === 2 && service && (
          <section className="space-y-2">
            <h2 className="font-bold text-lg">Com quem você quer fazer {service.name}?</h2>
            <button className="w-full text-left" onClick={() => { setProfessionalId(null); setStep(3); }}>
              <Card className="hover:border-primary transition-colors">
                <CardContent className="pt-4 flex items-center gap-3">
                  <Sparkles className="w-6 h-6 text-accent" />
                  <div>
                    <p className="font-semibold">Qualquer profissional</p>
                    <p className="text-sm text-muted-foreground">Primeiro horário livre</p>
                  </div>
                </CardContent>
              </Card>
            </button>
            {eligibleProfessionals.map((p) => (
              <button key={p.id} className="w-full text-left" onClick={() => { setProfessionalId(p.id); setStep(3); }}>
                <Card className="hover:border-primary transition-colors">
                  <CardContent className="pt-4 flex items-center gap-3">
                    <User className="w-6 h-6 text-primary" />
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      {p.specialty && <p className="text-sm text-muted-foreground">{p.specialty}</p>}
                    </div>
                  </CardContent>
                </Card>
              </button>
            ))}
            {eligibleProfessionals.length === 0 && (
              <p className="text-muted-foreground">Nenhum profissional disponível para este serviço no momento.</p>
            )}
          </section>
        )}

        {step === 3 && service && (
          <section className="space-y-4">
            <h2 className="font-bold text-lg">Escolha o dia e o horário</h2>
            <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
              {days.map((d) => (
                <button
                  key={d.date}
                  onClick={() => setDate(d.date)}
                  className={`flex-shrink-0 rounded-xl border px-3 py-2 text-center min-w-[64px] ${
                    date === d.date ? 'bg-primary text-white border-primary' : 'bg-card'
                  }`}
                >
                  <span className="block text-xs capitalize">{d.weekday}</span>
                  <span className="block font-bold">{d.label}</span>
                </button>
              ))}
            </div>

            {!date && <p className="text-muted-foreground">Toque em um dia para ver os horários livres.</p>}
            {date && slotsLoading && <p className="text-muted-foreground">Buscando horários…</p>}
            {date && !slotsLoading && slots.length === 0 && (
              <Card><CardContent className="pt-6 text-muted-foreground">
                Nenhum horário livre nesse dia. Tente outro dia — lembrando que pedimos
                pelo menos 2 horas de antecedência.
              </CardContent></Card>
            )}
            {date && !slotsLoading && slots.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map((s) => (
                  <Button
                    key={s.startTime}
                    variant={slot?.startTime === s.startTime ? 'default' : 'outline'}
                    onClick={() => { setSlot(s); setStep(4); }}
                  >
                    {timeLabel(s.startTime)}
                  </Button>
                ))}
              </div>
            )}
          </section>
        )}

        {step === 4 && service && slot && (
          <section className="space-y-4">
            <Card>
              <CardContent className="pt-4 space-y-1">
                <p className="font-semibold">{service.name} · {money(service.price)}</p>
                <p className="text-sm text-muted-foreground capitalize">
                  {new Date(slot.startTime).toLocaleString('pt-BR', {
                    weekday: 'long', day: '2-digit', month: 'long',
                    hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
                  })}
                  {' · '}
                  {professionalId
                    ? professionals.find((p) => p.id === professionalId)?.name
                    : professionals.find((p) => p.id === slot.professionalId)?.name || 'primeiro profissional livre'}
                </p>
              </CardContent>
            </Card>
            <div className="space-y-2">
              <Label htmlFor="nome">Seu nome</Label>
              <Input id="nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como o salão te chama?" autoComplete="name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="telefone">Seu WhatsApp (com DDD)</Label>
              <Input id="telefone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-9999" inputMode="tel" autoComplete="tel" />
            </div>
            {formError && <p className="text-destructive text-sm">{formError}</p>}
            <Button className="w-full h-12 text-base" onClick={submit} disabled={submitting}>
              {submitting ? 'Agendando…' : 'Confirmar agendamento'}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Você envia o pedido e o salão confirma. Sem pagamento agora.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
