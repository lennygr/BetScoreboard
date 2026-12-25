export type Esito = 'aperta' | 'vinta' | 'persa' | 'annullata' | 'cashout';

interface Base {
  id: string;
  /** Ora locale, AAAA-MM-GGTHH:mm */
  date: string;
  note?: string;
  /** Istante di inserimento (ms): ordina i movimenti dello stesso minuto */
  seq?: number;
}
export interface Cassa extends Base {
  kind: 'versamento' | 'prelievo';
  amount: number; // centesimi
  /** Salvadanaio in cui è finito il prelievo */
  pot?: string;
}
export interface Saldo extends Base {
  kind: 'saldo';
  amount: number;
}
export interface Giocata extends Base {
  kind: 'giocata';
  stake: number;
  odds?: number;
  status: Esito;
  /** Importo totale accreditato (puntata compresa), in centesimi */
  ret: number;
  settled?: string;
  /** Istante in cui è stata chiusa (ms) */
  closedSeq?: number;
  /** Puntata con credito bonus: non esce dal saldo */
  bonus?: boolean;
}
export type Movimento = Cassa | Saldo | Giocata;
export type Kind = Movimento['kind'];

export interface Salvadanaio {
  id: string;
  name: string;
  target: number | null;
  due: string | null;
  /** Spostamenti a mano, in centesimi (negativi se tolti) */
  moves: Array<{ id: string; date: string; amount: number }>;
}
export type TipoObiettivo = 'preleva' | 'perdita' | 'puntate' | 'pausa';
export interface Obiettivo {
  id: string;
  type: TipoObiettivo;
  /** Centesimi, oppure giorni per la pausa */
  target: number;
  start: string;
  due: string | null;
}
export interface Settings {
  pots: Salvadanaio[];
  goals: Obiettivo[];
  limit: number | null;
  seenSummary: string | null;
  lastBackup: string | null;
  imported: string[];
  demo: boolean;
}
export const DEFAULT_SETTINGS: Settings = { pots: [], goals: [], limit: null, seenSummary: null, lastBackup: null, imported: [], demo: false };

export const KIND_LABEL: Record<Kind, string> = { versamento: 'Versamento', prelievo: 'Prelievo', saldo: 'Saldo rilevato', giocata: 'Giocata' };
export const ESITO_LABEL: Record<Esito, string> = { aperta: 'Aperta', vinta: 'Vinta', persa: 'Persa', annullata: 'Annullata', cashout: 'Cash out' };
