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

const progressMessages: Record<VisitorProgressState, string> = {
  sending: 'Enviando seu progresso de visitante para a sua conta...',
  sent: 'Seu progresso de visitante foi enviado para a sua conta.',
  failed:
    'Não foi possível enviar seu progresso de visitante agora. Ele segue guardado neste aparelho e será enviado depois.',
};

const texts: CodeFlowTexts = {
  idPrefix: 'flu-account-register',
  headings: {
    email: 'Criar conta',
    code: 'Confirme seu e-mail',
    done: 'Conta criada',
  },
  leads: {
    email: 'Seu progresso de visitante será mantido quando você criar a conta.',
    code: (email) => (
      <>
        Enviamos as instruções para {email}. Se esse e-mail já tiver conta, a mensagem mostra como
        entrar. Se ainda não tiver, use o código de 6 dígitos para criar sua senha.
      </>
    ),
  },
  notes: { code: 'Seu progresso de visitante será mantido.' },
  passwordLabel: 'Senha',
  passwordHint: 'Use de 8 a 128 caracteres.',
  buttons: {
    email: 'Continuar',
    emailPending: 'Enviando...',
    code: 'Criar conta',
    codePending: 'Criando conta...',
    resend: 'Pedir outro código',
    resendPending: 'Enviando...',
    back: 'Usar outro e-mail',
  },
  nav: { prompt: 'Já tem conta?', action: 'Entrar' },
  resendStatus: 'Enviamos outro e-mail com as instruções.',
  fieldMessages: {
    email: 'Digite um e-mail válido.',
    code: 'Digite os 6 dígitos do código.',
    password: 'Use de 8 a 128 caracteres.',
  },
};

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
      texts={texts}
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
          <FormAlert message="Conta criada." tone="success" />
          <p className="flu-account-note" role="status">
            {progressState && progressMessages[progressState]}
          </p>
        </>
      }
    />
  );
}
