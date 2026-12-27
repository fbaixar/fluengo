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

const texts: CodeFlowTexts = {
  idPrefix: 'flu-account-reset',
  headings: {
    email: 'Recuperar senha',
    code: 'Confirme o código',
    done: 'Senha alterada',
  },
  leads: {
    email:
      'Se esse e-mail tiver uma conta, enviaremos um código de 6 dígitos para criar uma nova senha.',
    code: (email) => (
      <>
        Se esse e-mail tiver uma conta, a mensagem com o código de 6 dígitos chegará em instantes em{' '}
        {email}. Digite o código e a nova senha.
      </>
    ),
  },
  passwordLabel: 'Nova senha',
  passwordHint: 'Use de 8 a 128 caracteres.',
  buttons: {
    email: 'Enviar código',
    emailPending: 'Enviando...',
    code: 'Alterar senha',
    codePending: 'Alterando senha...',
    resend: 'Pedir outro código',
    resendPending: 'Enviando...',
    back: 'Usar outro e-mail',
  },
  nav: { prompt: 'Lembrou a senha?', action: 'Entrar' },
  resendStatus: 'Se esse e-mail tiver conta, enviamos outro código.',
  fieldMessages: {
    email: 'Digite um e-mail válido.',
    code: 'Digite os 6 dígitos do código.',
    password: 'Use de 8 a 128 caracteres.',
  },
};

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
      texts={texts}
      requestSchema={passwordResetRequestSchema}
      confirmSchema={passwordResetConfirmSchema}
      onRequestCode={onRequestCode}
      onConfirm={onConfirm}
      onSuccess={onSuccess}
      onNavigateLogin={onNavigateLogin}
      client={client}
      initialRequest={initialRequest}
      onRequestChange={onRequestChange}
      doneContent={
        <FormAlert message="Senha alterada. Você já está entrando na sua conta." tone="success" />
      }
    />
  );
}
