import { copy } from '../language/messages/account.ts';
import { copy as communityCopy } from '../language/messages/community.ts';
import {
  profileRequestSchema,
  registrationConfirmSchema,
  registrationRequestSchema,
  type ProfileRequest,
  type RegistrationConfirm,
  type SessionResponse,
} from '@fluengo/contracts';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ProfileFields } from '../community/ProfileFields.tsx';
import {
  CodeFlow,
  type CodeFlowTexts,
  type CodeRequest,
  type CodeRequested,
  type PendingCodeRequest,
} from './CodeFlow.tsx';
import { identity, legalReady } from '../legal/identity.ts';
import { LegalAcceptance } from '../legal/LegalLinks.tsx';
import { AccountChoices, marketingTextVersion } from './AccountChoices.tsx';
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
  /** Salva país e participação logo depois de criar a conta; se falhar, a conta continua valendo. */
  onSaveProfile?: (request: ProfileRequest, owner: string) => Promise<unknown>;
  /** Ação direta para voltar a estudar depois de criar a conta. */
  onContinue?: { href: string; label: string } | undefined;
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
  onSaveProfile,
  onContinue,
}: RegisterProps) {
  const [country, setCountry] = useState<string | null>(null);
  const [community, setCommunity] = useState(false);
  const [profileState, setProfileState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  const [adult, setAdult] = useState(false);
  const [adultMissing, setAdultMissing] = useState(false);
  const adultRef = useRef<HTMLInputElement>(null);
  const [marketing, setMarketing] = useState(false);

  const checkChoices = () => {
    setAdultMissing(!adult);
    if (!adult) adultRef.current?.focus();
    return adult;
  };
  /** As escolhas são de um e-mail só: trocar o e-mail começa de novo. */
  const clearChoices = () => {
    setCountry(null);
    setCommunity(false);
    setAdult(false);
    setAdultMissing(false);
    setMarketing(false);
  };
  const confirm = (request: RegistrationConfirm) =>
    onConfirm({
      ...request,
      acceptance: {
        adult: true,
        ...(legalReady() && { terms: identity.vigencia }),
        marketing: { granted: marketing, textVersion: marketingTextVersion },
      },
    });

  const handleSuccess = (session: SessionResponse) => {
    onSuccess?.(session);
    if (!onSaveProfile) return;
    const parsed = profileRequestSchema.safeParse({ country, community });
    if (!parsed.success) {
      setProfileState('failed');
      return;
    }
    setProfileState('saving');
    void Promise.resolve()
      .then(() => onSaveProfile(parsed.data, session.user.id))
      .then(
        () => setProfileState('saved'),
        () => setProfileState('failed'),
      );
  };

  const profileMessages = {
    idle: null,
    saving: communityCopy().salvandoComunidade,
    saved: communityCopy().comunidadeSalva,
    failed: communityCopy().comunidadeNaoSalva,
  };
  const profileMessage = profileMessages[profileState];

  return (
    <CodeFlow
      texts={texts()}
      requestSchema={registrationRequestSchema}
      confirmSchema={registrationConfirmSchema}
      onRequestCode={onRequestCode}
      onConfirm={confirm}
      checkExtra={checkChoices}
      onBack={clearChoices}
      onSuccess={handleSuccess}
      onNavigateLogin={onNavigateLogin}
      client={client}
      initialRequest={initialRequest}
      onRequestChange={onRequestChange}
      codeExtra={(pending) => (
        <>
          <ProfileFields
            idPrefix="register-profile"
            country={country}
            community={community}
            disabled={pending}
            onChange={(nextCountry, nextCommunity) => {
              setCountry(nextCountry);
              setCommunity(nextCommunity);
            }}
          />
          <AccountChoices
            adult={adult}
            adultMissing={adultMissing}
            adultRef={adultRef}
            marketing={marketing}
            disabled={pending}
            onAdult={(next) => {
              setAdult(next);
              setAdultMissing(false);
            }}
            onMarketing={setMarketing}
          />
        </>
      )}
      beforeEmail={<LegalAcceptance />}
      doneContent={
        <>
          <FormAlert message={copy().avisoContaCriada} tone="success" />
          {profileMessage && (
            <p className="flu-account-note" role={profileState === 'failed' ? 'alert' : 'status'}>
              {profileMessage}
            </p>
          )}
          <p className="flu-account-note" role="status">
            {progressState && progressMessages()[progressState]}
          </p>
          {onContinue && (
            <Link className="flu-account-button flu-account-button--primary" to={onContinue.href}>
              {onContinue.label}
            </Link>
          )}
        </>
      }
    />
  );
}
