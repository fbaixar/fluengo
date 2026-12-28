import { copy } from '../language/messages/account.ts';
import {
  registrationConfirmSchema,
  registrationRequestSchema,
  type RegistrationConfirm,
  type SessionResponse,
} from '@fluengo/contracts';
import {
  CodeFlow,
  type CodeFlowTexts,
  type CodeRequest,
  type CodeRequested,
  type PendingCodeRequest,
} from './CodeFlow.tsx';
import { FormAlert } from './shared.tsx';
import './Account.css';

export type VisitorProgressState = 'sending' | 'sent' | 'failed';

export interface RegisterProps {
  onRequestCode: (request: CodeRequest) => Promise<CodeRequested>;
  onConfirm: (request: RegistrationConfirm) => Promise<SessionResponse>;
  onSuccess?: (session: SessionResponse) => void;
  onNavigateLogin?: () => void;
  client?: 'web' | 'android';
  /** Pedido em andamento guardado pelo aparelho para retomar o passo do código. */
  initialRequest?: PendingCodeRequest | null;
  /** Avisa o pedido novo (sem código nem senha) ou null ao limpar. */
  onRequestChange?: (request: PendingCodeRequest | null) => void;
  /** Estado real do envio do progresso de visitante depois de criar a conta. */
  progressState?: VisitorProgressState;
}

const progressMessages = (): Record<VisitorProgressState, string> => ({
  sending: copy().enviandoSeuProgressoDeVisitantePara,
  sent: copy().seuProgressoDeVisitanteFoiEnviado,
  failed: copy().naoFoiPossivelEnviarSeuProgresso,
});

const texts = (): CodeFlowTexts => ({
  idPrefix: 'flu-account-register',
  headings: {
    email: copy().criarConta,
    code: copy().confirmeSeuEMail,
    done: copy().contaCriada,
  },
  leads: {
    email: copy().seuProgressoDeVisitanteSeraMantido,
    code: (email) => <>{copy().instrucoes(email)}</>,
  },
  notes: { code: copy().notaVisitante },
  passwordLabel: copy().senha,
  passwordHint: copy().useDeACaracteres,
  buttons: {
    email: copy().continuar,
    emailPending: copy().enviando,
    code: copy().criarConta,
    codePending: copy().criandoConta,
    resend: copy().pedirOutroCodigo,
    resendPending: copy().enviando,
    back: copy().usarOutroEMail,
  },
  nav: { prompt: copy().jaTemConta, action: copy().entrar },
  resendStatus: copy().enviamosOutroEMailComAs,
  fieldMessages: {
    email: copy().digiteUmEMailValido,
    code: copy().digiteOsDigitosDoCodigo,
    password: copy().useDeACaracteres,
  },
});

export function Register({
  onRequestCode,
  onConfirm,
  onSuccess,
  onNavigateLogin,
  client = 'web',
  initialRequest,
  onRequestChange,
  progressState,
}: RegisterProps) {
  return (
    <CodeFlow
      texts={texts()}
      requestSchema={registrationRequestSchema}
      confirmSchema={registrationConfirmSchema}
      onRequestCode={onRequestCode}
      onConfirm={onConfirm}
      onSuccess={onSuccess}
      onNavigateLogin={onNavigateLogin}
      client={client}
      initialRequest={initialRequest}
      onRequestChange={onRequestChange}
      doneContent={
        <>
          <FormAlert message={copy().avisoContaCriada} tone="success" />
          <p className="flu-account-note" role="status">
            {progressState && progressMessages()[progressState]}
          </p>
        </>
      }
    />
  );
}
