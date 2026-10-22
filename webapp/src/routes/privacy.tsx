import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Vodsters" },
      {
        name: "description",
        content:
          "Vodsters Privacy Policy: learn what data we collect, how we use it, and how to contact us.",
      },
      { property: "og:title", content: "Privacy Policy — Vodsters" },
      {
        property: "og:description",
        content:
          "Learn what data Vodsters collects, how we use it, and how to contact us.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vodsters.com/privacy" },
    ],
    links: [{ rel: "canonical", href: "https://vodsters.com/privacy" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { lang } = useI18n();
  const spanish = lang === "es";

  return (
    <main className="min-h-screen bg-background px-4 py-12 sm:px-6">
      <article className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface p-6 text-foreground sm:p-10">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {spanish ? "Última actualización: 5 de octubre de 2026" : "Last updated October 5, 2026"}
        </p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-foreground/90">
          <section>
            <p>
              This Privacy Notice for Vodsters ("we," "us," or "our") describes how and why we might access, collect, store, use, and/or share ("process") your personal information when you use our services ("Services"), including when you:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Visit our website at vodsters.com or any website of ours that links to this Privacy Notice</li>
              <li>Engage with us in other related ways, including any marketing or events</li>
            </ul>
            <p className="mt-3">
              <strong>Questions or concerns?</strong> Reading this Privacy Notice will help you understand your privacy rights and choices. We are responsible for making decisions about how your personal information is processed. If you do not agree with our policies and practices, please do not use our Services. If you still have any questions or concerns, please contact us at{" "}
              <a
                href="mailto:santiago@vodsters.com"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                santiago@vodsters.com
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              {spanish ? "Verificación de identidad" : "Identity verification"}
            </h2>
            {spanish ? (
              <div className="mt-2 space-y-3">
                <p>Los creadores deben verificar su identidad antes de subir contenido. La verificación la realiza nuestro socio Didit, que actúa como encargado del tratamiento y procesa los datos en la UE (AWS Irlanda).</p>
                <p><strong>Qué recopila Didit:</strong> una foto de tu documento de identidad, un selfie y una prueba de vida, tu plantilla biométrica facial e información sobre el dispositivo y la dirección IP.</p>
                <p><strong>Por qué:</strong> para confirmar que eres una persona real, mayor de 18 años, que solo tienes una cuenta de creador y para aplicar los bloqueos.</p>
                <p><strong>Base jurídica:</strong> tu consentimiento explícito, otorgado antes de la verificación. Puedes retirarlo en cualquier momento, pero no podrás subir contenido sin verificarte.</p>
                <p><strong>Qué almacena Vodsters:</strong> únicamente tu estado de verificación y los identificadores de referencia. Nunca almacenamos tu documento de identidad, tu selfie ni tus datos faciales.</p>
                <p><strong>Durante cuánto tiempo:</strong> Didit conserva los datos de verificación durante un máximo de 2 años y después los elimina. Si se bloquea una cuenta, el rostro de la persona se añade a una lista de bloqueo mientras dure el bloqueo, y conservamos el registro del bloqueo aunque se elimine la cuenta, para que la misma persona no pueda volver con una cuenta nueva.</p>
                <p><strong>Tus derechos:</strong> puedes solicitar el acceso a tus datos o su eliminación escribiendo a <a href="mailto:santiago@vodsters.com" className="text-link underline underline-offset-2 transition-colors hover:text-foreground">santiago@vodsters.com</a>.</p>
              </div>
            ) : (
              <div className="mt-2 space-y-3">
                <p>Creators must verify their identity before uploading. Verification is done by our partner Didit, which acts as our processor and processes data in the EU (AWS Ireland).</p>
                <p><strong>What Didit collects:</strong> a photo of your ID document, a selfie and liveness check, your face biometric template, and device and IP information.</p>
                <p><strong>Why:</strong> to confirm you're a real person, 18 or older, with only one creator account, and to enforce bans.</p>
                <p><strong>Legal basis:</strong> your explicit consent, given before verification. You can withdraw it at any time, but you won't be able to upload without verification.</p>
                <p><strong>What Vodsters stores:</strong> only your verification status and reference IDs. We never store your ID document, your selfie, or your face data.</p>
                <p><strong>How long:</strong> Didit keeps verification data for up to 2 years, then deletes it. If an account is banned, the person's face is added to a ban list for as long as the ban lasts, and we keep the ban record even if the account is deleted, so the same person can't return with a new account.</p>
                <p><strong>Your rights:</strong> you can request access to or deletion of your data by emailing <a href="mailto:santiago@vodsters.com" className="text-link underline underline-offset-2 transition-colors hover:text-foreground">santiago@vodsters.com</a>.</p>
              </div>
            )}
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Summary of Key Points
            </h2>
            <p className="mt-2">
              This summary provides key points from our Privacy Notice, but you can find out more details about any of these topics by clicking the link following each key point or by using our table of contents below to find the section you are looking for.
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong>What personal information do we process?</strong> When you visit, use, or navigate our Services, we may process personal information depending on how you interact with us and the Services, the choices you make, and the products and features you use.
              </li>
              <li>
                <strong>Do we process any sensitive personal information?</strong> Some of the information may be considered "special" or "sensitive" in certain jurisdictions, for example your racial or ethnic origins, sexual orientation, and religious beliefs.{" "}
                {spanish
                  ? "Para los creadores que verifican su identidad, nuestro socio Didit procesa datos biométricos (una plantilla facial), que constituyen información personal sensible. Solo los tratamos con tu consentimiento explícito. Consulta la sección «Verificación de identidad» de arriba."
                  : "For creators who verify their identity, our partner Didit processes biometric data (a face template), which is sensitive personal information. We process it only with your explicit consent. See 'Identity verification' above."}
              </li>
              <li>
                <strong>Do we collect any information from third parties?</strong>{" "}
                {spanish
                  ? "Recibimos los resultados de la verificación (el estado y los identificadores de referencia) de nuestro socio de verificación de identidad, Didit."
                  : "We receive verification results (status and reference IDs) from our identity verification partner, Didit."}
              </li>
              <li>
                <strong>How do we process your information?</strong> We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law. We may also process your information for other purposes with your consent. We process your information only when we have a valid legal reason to do so.
              </li>
              <li>
                <strong>In what situations and with which parties do we share personal information?</strong> We may share information in specific situations and with specific third parties.
              </li>
              <li>
                <strong>How do we keep your information safe?</strong> We have adequate organizational and technical processes and procedures in place to protect your personal information. However, no electronic transmission over the internet or information storage technology can be guaranteed to be 100% secure, so we cannot promise or guarantee that hackers, cybercriminals, or other unauthorized third parties will not be able to defeat our security and improperly collect, access, steal, or modify your information.
              </li>
              <li>
                <strong>What are your rights?</strong> Depending on where you are located geographically, the applicable privacy law may mean you have certain rights regarding your personal information.
              </li>
              <li>
                <strong>How do you exercise your rights?</strong> The easiest way to exercise your rights is by visiting{" "}
                <a
                  href="https://vodsters.com/privacy"
                  className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
                >
                  https://vodsters.com/privacy
                </a>
                , or by contacting us. We will consider and act upon any request in accordance with applicable data protection laws.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Table of Contents
            </h2>
            <ol className="mt-3 list-decimal space-y-1 pl-5">
              <li>What information do we collect?</li>
              <li>How do we process your information?</li>
              <li>What legal bases do we rely on to process your personal information?</li>
              <li>When and with whom do we share your personal information?</li>
              <li>Do we use cookies and other tracking technologies?</li>
              <li>How do we handle your social logins?</li>
              <li>How long do we keep your information?</li>
              <li>How do we keep your information safe?</li>
              <li>What are your privacy rights?</li>
              <li>Controls for do-not-track features</li>
              <li>Do United States residents have specific privacy rights?</li>
              <li>Do we make updates to this notice?</li>
              <li>How can you contact us about this notice?</li>
              <li>How can you review, update, or delete the data we collect from you?</li>
            </ol>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              1. What Information Do We Collect?
            </h2>
            <p className="mt-2 font-semibold">Personal information you disclose to us</p>
            <p className="mt-1 italic">In Short: We collect personal information that you provide to us.</p>
            <p className="mt-2">
              We collect personal information that you voluntarily provide to us when you register on the Services, express an interest in obtaining information about us or our products and Services, when you participate in activities on the Services, or otherwise when you contact us.
            </p>
            <p className="mt-3 font-semibold">Personal Information Provided by You.</p>
            <p className="mt-1">
              The personal information that we collect depends on the context of your interactions with us and the Services, the choices you make, and the products and features you use. The personal information we collect may include the following:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>email addresses</li>
              <li>usernames</li>
              <li>names</li>
              <li>contact or authentication data</li>
            </ul>
            <p className="mt-3 font-semibold">Sensitive Information.</p>
            <p className="mt-1">
              {spanish
                ? "Para los creadores que verifican su identidad, nuestro socio Didit procesa datos biométricos (una plantilla facial), que constituyen información personal sensible. Solo los tratamos con tu consentimiento explícito. Consulta la sección «Verificación de identidad» de arriba."
                : "For creators who verify their identity, our partner Didit processes biometric data (a face template), which is sensitive personal information. We process it only with your explicit consent. See 'Identity verification' above."}
            </p>
            <p className="mt-3 font-semibold">Social Media Login Data.</p>
            <p className="mt-1">
              We may provide you with the option to register with us using your existing social media account details. If you choose to register in this way, we will collect certain profile information about you from the social media provider, as described in the section called "How do we handle your social logins?" below.
            </p>
            <p className="mt-3">
              All personal information that you provide to us must be true, complete, and accurate, and you must notify us of any changes to such personal information.
            </p>
            <p className="mt-3 font-semibold">Google API.</p>
            <p className="mt-1">
              Our use of information received from Google APIs will adhere to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              2. How Do We Process Your Information?
            </h2>
            <p className="mt-1 italic">In Short: We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law.</p>
            <p className="mt-2">
              We process your personal information for a variety of reasons, depending on how you interact with our Services, including:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>To facilitate account creation and authentication and otherwise manage user accounts.</strong> We may process your information so you can create and log in to your account, as well as keep your account in working order.
              </li>
              <li>
                <strong>To save or protect an individual's vital interest.</strong> We may process your information when necessary to save or protect an individual's vital interest, such as to prevent harm.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              3. What Legal Bases Do We Rely On To Process Your Information?
            </h2>
            <p className="mt-1 italic">In Short: We only process your personal information when we believe it is necessary and we have a valid legal reason (i.e., legal basis) to do so under applicable law.</p>
            <p className="mt-3 font-semibold">If you are located in the EU or UK, this section applies to you.</p>
            <p className="mt-1">
              The General Data Protection Regulation (GDPR) and UK GDPR require us to explain the valid legal bases we rely on in order to process your personal information. As such, we may rely on the following legal bases:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>Consent.</strong> We may process your information if you have given us permission (i.e., consent) to use your personal information for a specific purpose. You can withdraw your consent at any time.
              </li>
              <li>
                <strong>Legal Obligations.</strong> We may process your information where we believe it is necessary for compliance with our legal obligations, such as to cooperate with a law enforcement body or regulatory agency, exercise or defend our legal rights, or disclose your information as evidence in litigation in which we are involved.
              </li>
              <li>
                <strong>Vital Interests.</strong> We may process your information where we believe it is necessary to protect your vital interests or the vital interests of a third party, such as situations involving potential threats to the safety of any person.
              </li>
            </ul>
            <p className="mt-3 font-semibold">If you are located in Canada, this section applies to you.</p>
            <p className="mt-1">
              We may process your information if you have given us specific permission (i.e., express consent) to use your personal information for a specific purpose, or in situations where your permission can be inferred (i.e., implied consent). You can withdraw your consent at any time.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              4. When And With Whom Do We Share Your Personal Information?
            </h2>
            <p className="mt-1 italic">In Short: We may share information in specific situations described in this section and/or with the following third parties.</p>
            <p className="mt-2">
              We may need to share your personal information in the following situations:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>Business Transfers.</strong> We may share or transfer your information in connection with, or during negotiations of, any merger, sale of company assets, financing, or acquisition of all or a portion of our business to another company.
              </li>
              <li>
                <strong>{spanish ? "Verificación de identidad." : "Identity verification."}</strong>{" "}
                {spanish
                  ? "Los creadores que deciden subir contenido comparten su documento de identidad, su selfie y la información de su dispositivo con nuestro encargado del tratamiento Didit, como se describe en la sección «Verificación de identidad» de arriba."
                  : "Creators who choose to upload share their ID document, selfie, and device information with our processor Didit, as described in 'Identity verification' above."}
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              5. Do We Use Cookies And Other Tracking Technologies?
            </h2>
            <p className="mt-1 italic">In Short: We may use cookies and other tracking technologies to collect and store your information.</p>
            <p className="mt-2">
              We may use cookies and similar tracking technologies (like web beacons and pixels) to gather information when you interact with our Services. Some online tracking technologies help us maintain the security of our Services and your account, prevent crashes, fix bugs, save your preferences, and assist with basic site functions.
            </p>
            <p className="mt-2">
              Specific information about how we use such technologies and how you can refuse certain cookies is set out in our Cookie Notice.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              6. How Do We Handle Your Social Logins?
            </h2>
            <p className="mt-1 italic">In Short: If you choose to register or log in to our Services using a social media account, we may have access to certain information about you.</p>
            <p className="mt-2">
              Our Services offer you the ability to register and log in using your third-party social media account details (like your Google login). Where you choose to do this, we will receive certain profile information about you from your social media provider. The profile information we receive may vary depending on the social media provider concerned, but will often include your name and email address, as well as other information you choose to make public on such a platform.
            </p>
            <p className="mt-2">
              We will use the information we receive only for the purposes that are described in this Privacy Notice or that are otherwise made clear to you on the relevant Services. Please note that we do not control, and are not responsible for, other uses of your personal information by your third-party social media provider. We recommend that you review their privacy notice to understand how they collect, use, and share your personal information.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              7. How Long Do We Keep Your Information?
            </h2>
            <p className="mt-1 italic">In Short: We keep your information for as long as necessary to fulfill the purposes outlined in this Privacy Notice unless otherwise required by law.</p>
            <p className="mt-2">
              We will only keep your personal information for as long as it is necessary for the purposes set out in this Privacy Notice, unless a longer retention period is required or permitted by law. No purpose in this notice will require us keeping your personal information for longer than the period of time in which users have an account with us.{" "}
              {spanish
                ? "Excepto los registros de bloqueo, que conservamos después de la eliminación de la cuenta, como se describe en la sección «Verificación de identidad» de arriba."
                : "Except for ban records, which we keep after account deletion as described in 'Identity verification' above."}
            </p>
            <p className="mt-2">
              When we have no ongoing legitimate business need to process your personal information, we will either delete or anonymize such information, or, if this is not possible, then we will securely store your personal information and isolate it from any further processing until deletion is possible.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              8. How Do We Keep Your Information Safe?
            </h2>
            <p className="mt-1 italic">In Short: We aim to protect your personal information through a system of organizational and technical security measures.</p>
            <p className="mt-2">
              We have implemented appropriate and reasonable technical and organizational security measures designed to protect the security of any personal information we process. However, despite our safeguards, no electronic transmission over the Internet or information storage technology can be guaranteed to be 100% secure, so we cannot promise or guarantee that hackers, cybercriminals, or other unauthorized third parties will not be able to defeat our security and improperly collect, access, steal, or modify your information. You should only access the Services within a secure environment.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              9. What Are Your Privacy Rights?
            </h2>
            <p className="mt-1 italic">In Short: Depending on your state or country of residence, you may have rights that allow you greater access to and control over your personal information.</p>
            <p className="mt-2">
              In some regions (like the EEA, UK, Switzerland, and Canada), you have certain rights under applicable data protection laws. These may include the right (i) to request access and obtain a copy of your personal information, (ii) to request rectification or erasure, (iii) to restrict the processing of your personal information, (iv) if applicable, to data portability, and (v) not to be subject to automated decision-making. In certain circumstances, you may also have the right to object to the processing of your personal information.
            </p>
            <p className="mt-2">
              You can make such a request by contacting us using the contact details provided in the section "How can you contact us about this notice?" below. We will consider and act upon any request in accordance with applicable data protection laws.
            </p>
            <p className="mt-2">
              If you are located in the EEA or UK and you believe we are unlawfully processing your personal information, you also have the right to complain to your Member State data protection authority or UK data protection authority. If you are located in Switzerland, you may contact the Federal Data Protection and Information Commissioner.
            </p>
            <p className="mt-3 font-semibold">Withdrawing your consent:</p>
            <p className="mt-1">
              If we are relying on your consent to process your personal information, you have the right to withdraw your consent at any time by contacting us using the contact details provided below. However, please note that this will not affect the lawfulness of the processing before its withdrawal.
            </p>
            <p className="mt-3 font-semibold">Account Information.</p>
            <p className="mt-1">
              If you would at any time like to review or change the information in your account or terminate your account, you can log in to your account settings and update your user account. Upon your request to terminate your account, we will deactivate or delete your account and information from our active databases. However, we may retain some information to prevent fraud, troubleshoot problems, assist with investigations, enforce our legal terms, and/or comply with applicable legal requirements.
            </p>
            <p className="mt-2">
              If you have questions or comments about your privacy rights, you may email us at{" "}
              <a
                href="mailto:santiago@vodsters.com"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                santiago@vodsters.com
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              10. Controls For Do-Not-Track Features
            </h2>
            <p className="mt-2">
              Most web browsers and some mobile operating systems and mobile applications include a Do-Not-Track ("DNT") feature or setting you can activate to signal your privacy preference not to have data about your online browsing activities monitored and collected. At this stage, no uniform technology standard for recognizing and implementing DNT signals has been finalized. As such, we do not currently respond to DNT browser signals or any other mechanism that automatically communicates your choice not to be tracked online.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              11. Do United States Residents Have Specific Privacy Rights?
            </h2>
            <p className="mt-1 italic">In Short: If you are a resident of certain US states, you may have the right to request access to and receive details about the personal information we maintain about you and how we have processed it, correct inaccuracies, get a copy of, or delete your personal information.</p>
            <p className="mt-2">
              We have not disclosed, sold, or shared any personal information to third parties for a business or commercial purpose in the preceding twelve (12) months. We will not sell or share personal information in the future belonging to website visitors, users, and other consumers.
            </p>
            <p className="mt-3 font-semibold">Your Rights.</p>
            <p className="mt-1">
              You have rights under certain US state data protection laws. These include the right to know whether we are processing your personal data, the right to access it, the right to correct inaccuracies, the right to request deletion, the right to obtain a copy of the data you shared with us, and the right to non-discrimination for exercising your rights.
            </p>
            <p className="mt-3 font-semibold">How to Exercise Your Rights.</p>
            <p className="mt-1">
              To exercise these rights, you can contact us by visiting{" "}
              <a
                href="https://vodsters.com/privacy"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                https://vodsters.com/privacy
              </a>
              , by emailing us at{" "}
              <a
                href="mailto:santiago@vodsters.com"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                santiago@vodsters.com
              </a>
              , or by referring to the contact details at the bottom of this document.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              12. Do We Make Updates To This Notice?
            </h2>
            <p className="mt-1 italic">In Short: Yes, we will update this notice as necessary to stay compliant with relevant laws.</p>
            <p className="mt-2">
              We may update this Privacy Notice from time to time. The updated version will be indicated by an updated "Revised" date at the top of this Privacy Notice. If we make material changes, we may notify you either by prominently posting a notice of such changes or by directly sending you a notification. We encourage you to review this Privacy Notice frequently to be informed of how we are protecting your information.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              13. How Can You Contact Us About This Notice?
            </h2>
            <p className="mt-2">
              If you have questions or comments about this notice, you may email us at{" "}
              <a
                href="mailto:santiago@vodsters.com"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                santiago@vodsters.com
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-foreground">
              14. How Can You Review, Update, Or Delete The Data We Collect From You?
            </h2>
            <p className="mt-2">
              Based on the applicable laws of your country or state of residence, you may have the right to request access to the personal information we collect from you, details about how we have processed it, correct inaccuracies, or delete your personal information. You may also have the right to withdraw your consent to our processing of your personal information. These rights may be limited in some circumstances by applicable law. To request to review, update, or delete your personal information, please visit:{" "}
              <a
                href="https://vodsters.com/privacy"
                className="text-link underline underline-offset-2 transition-colors hover:text-foreground"
              >
                https://vodsters.com/privacy
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-10 border-t border-border pt-6">
          <Link
            to="/"
            className="text-sm font-medium text-link transition-colors hover:text-foreground"
          >
            &larr; Back to home
          </Link>
        </div>
      </article>
    </main>
  );
}
