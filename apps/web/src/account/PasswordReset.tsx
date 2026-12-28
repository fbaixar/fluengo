import { copy } from '../language/messages/account.ts';
import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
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

type PasswordResetConfirm = RegistrationConfirm;

export interface PasswordResetProps {
  onRequestCode: (request: CodeRequest) => Promise<CodeRequested>;
  onConfirm: (request: PasswordResetConfirm) => Promise<SessionResponse>;
  onSuccess?: (session: SessionResponse) => void;
  onNavigateLogin?: () => void;
  client?: 'web' | 'android';
  /** Pedido em andamento guardado pelo aparelho para retomar o passo do código. */
  initialRequest?: PendingCodeRequest | null;
  /** Avisa o pedido novo (sem código nem senha) ou null ao limpar. */
  onRequestChange?: (request: PendingCodeRequest | null) => void;
}

const texts = (): CodeFlowTexts => ({
  idPrefix: 'flu-account-reset',
  headings: {
    email: copy().recuperarSenha,
    code: copy().confirmeOCodigo,
    done: copy().senhaAlterada,
  },
  leads: {
    email: copy().seEsseEMailTiverUma,
    code: (email) => <>{copy().confirmacao(email)}</>,
  },
  passwordLabel: copy().novaSenha,
  passwordHint: copy().useDeACaracteres,
  buttons: {
    email: copy().enviarCodigo,
    emailPending: copy().enviando,
    code: copy().alterarSenha,
    codePending: copy().alterandoSenha,
    resend: copy().pedirOutroCodigo,
    resendPending: copy().enviando,
    back: copy().usarOutroEMail,
  },
  nav: { prompt: copy().lembrouASenha, action: copy().entrar },
  resendStatus: copy().seEsseEMailTiverConta,
  fieldMessages: {
    email: copy().digiteUmEMailValido,
    code: copy().digiteOsDigitosDoCodigo,
    password: copy().useDeACaracteres,
  },
});

export function PasswordReset({
  onRequestCode,
  onConfirm,
  onSuccess,
  onNavigateLogin,
  client = 'web',
  initialRequest,
  onRequestChange,
}: PasswordResetProps) {
  return (
    <CodeFlow
      texts={texts()}
      requestSchema={passwordResetRequestSchema}
      confirmSchema={passwordResetConfirmSchema}
      onRequestCode={onRequestCode}
      onConfirm={onConfirm}
      onSuccess={onSuccess}
      onNavigateLogin={onNavigateLogin}
      client={client}
      initialRequest={initialRequest}
      onRequestChange={onRequestChange}
      doneContent={<FormAlert message={copy().avisoSenhaAlterada} tone="success" />}
    />
  );
}
