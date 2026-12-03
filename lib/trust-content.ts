export interface ITrustPage {
  slug: string;
  title: string;
  description: string;
  sections: { title: string; paragraphs: string[] }[];
}

export const supportEmail = 'francoiscoding@yahoo.com';
export const copyrightOwner = 'FrancoisCoding';

/** Product facts and proposed policy wording for owner review before production launch. */
export const trustPages: ITrustPage[] = [
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    description:
      'How Ward Rounds uses account information, study materials, and learning activity.',
    sections: [
      {
        title: 'Information used to provide your study tools',
        paragraphs: [
          'FrancoisCoding operates Ward Rounds. We use account and sign-in information, ' +
          'uploaded course materials, extracted content, generated activities, responses, ' +
          'scores, highlights, and study preferences to provide and save your learning ' +
          'experience.',
          'Supabase supports authentication, database records, and file storage. Hosting and ' +
          'service providers also process the technical information needed to deliver the ' +
          'site. Contact us with questions about your data or a request to access, correct, ' +
          'or delete it.',
        ],
      },
      {
        title: 'AI processing and private materials',
        paragraphs: [
          'When you request generation, selected course content is sent to Google Gemini to ' +
          'create study activities. Google processing and data-use terms depend on the API ' +
          'service configuration. Do not upload sensitive, confidential, personal, or ' +
          'patient-identifying information.',
          'Your study sets, uploaded materials, private quizzes, vocabulary decks, and ' +
          'patient scenarios are private within the application. Publishing a reviewed quiz ' +
          'shares approved quiz content, not the underlying uploads or private source ' +
          'references. Source grounding does not guarantee that generated content is correct.',
        ],
      },
      {
        title: 'Public contributions and your choices',
        paragraphs: [
          'Published quiz content, display author names, likes, and comments are visible to ' +
          'other visitors. A leaderboard displays your chosen public name and score only when ' +
          'you opt in. Reports and reporter identities are not public.',
          'Use the library to delete materials and quizzes, withdraw a publication, manage ' +
          'comments, or remove a shared score. Deleting or withdrawing public content does ' +
          'not remove copies another person already made. Contact us for account deletion, ' +
          'retention, backup, and service-provider questions. We verify requests before ' +
          'disclosing or changing account data.',
        ],
      },
    ],
  },
  {
    slug: 'terms',
    title: 'Terms and Conditions',
    description: 'Conditions for using Ward Rounds as an educational study tool.',
    sections: [
      {
        title: 'Educational use',
        paragraphs: [
          'Ward Rounds is a study tool for adult nursing and medical learners. Use it only if ' +
          'you are at least 18. It does not provide patient care, medical advice, ' +
          'professional certification, or a promise about exam questions or results.',
          'AI-generated questions, definitions, and explanations can be incomplete or ' +
          'incorrect. Review sources and instructor guidance. Do not use a practice score or ' +
          'generated answer to make a real clinical decision.',
        ],
      },
      {
        title: 'Your account and contributions',
        paragraphs: [
          'Keep account credentials secure. Upload, process, and publish only material you ' +
          'have permission to use. You retain your rights in your contributions and authorize ' +
          'the processing and display needed for the features you choose. A private upload ' +
          'does not grant permission to publish it.',
          'Review the exact public preview before publishing. Remove patient identifiers, ' +
          'confidential details, and material you cannot share. Follow the Acceptable Use ' +
          'policy and report problems through the quiz controls or support email.',
        ],
      },
      {
        title: 'Availability and moderation',
        paragraphs: [
          'Features and generated results can change or become unavailable. Keep your own ' +
          'copies of important study materials. Reports may lead to removal of public content ' +
          'or restrictions on its republication. Contact FrancoisCoding about access, content ' +
          'decisions, or these terms.',
        ],
      },
    ],
  },
  {
    slug: 'cookies',
    title: 'Cookies and Device Storage',
    description: 'The cookies and device preferences used for sign-in, guest play, and game audio.',
    sections: [
      {
        title: 'Essential session cookies',
        paragraphs: [
          'Supabase authentication cookies support sign-in and authenticated requests. Guest ' +
          'quiz-play and anonymous-reporting session cookies support temporary progress and ' +
          'rate limits; those application cookies last up to 24 hours. They are not ' +
          'advertising identifiers.',
        ],
      },
      {
        title: 'Audio preferences on this device',
        paragraphs: [
          'The local-storage entry ward-rounds-audio-v1 remembers mute, volume, and timer ' +
          'ticking. It contains no quiz answers or account credentials and stays until you ' +
          'clear site storage. Preferences are local to this browser and do not synchronize ' +
          'to other devices.',
        ],
      },
      {
        title: 'Your controls',
        paragraphs: [
          'Use the game audio controls to change these preferences. You can remove cookies ' +
          'and storage in your browser settings. Clearing essential cookies signs you out and ' +
          'may end access to guest progress. The current application does not install ' +
          'advertising or optional analytics cookies.',
        ],
      },
    ],
  },
  {
    slug: 'contact',
    title: 'Contact Us',
    description:
      'Contact FrancoisCoding for support, privacy questions, accessibility, and content reports.',
    sections: [
      {
        title: 'Support and privacy requests',
        paragraphs: [
          'Email francoiscoding@yahoo.com for account help, data requests, accessibility ' +
          'feedback, or questions about Ward Rounds. Include the page address and a short ' +
          'description of what you need. Do not email passwords, API keys, real patient ' +
          'information, or full private course files.',
        ],
      },
      {
        title: 'Report public content',
        paragraphs: [
          'Use Report quiz or Report comment on the relevant public page, or email the ' +
          'support address with the public link and concern. For patient identifiers or ' +
          'private material, clearly identify the privacy issue without repeating sensitive ' +
          'information. Reports are reviewed privately; reporting does not automatically ' +
          'remove content.',
        ],
      },
    ],
  },
  {
    slug: 'acceptable-use',
    title: 'Acceptable Use',
    description:
      'Keep study materials, public contributions, and community interactions appropriate.',
    sections: [
      {
        title: 'Share responsibly',
        paragraphs: [
          'Use only materials you are authorized to upload and process. Do not upload or ' +
          'publish real patient identifiers, confidential clinical records, private account ' +
          'information, leaked exams, or content that infringes another person’s rights. ' +
          'Follow your school’s academic-integrity rules.',
        ],
      },
      {
        title: 'Protect the learning community',
        paragraphs: [
          'Do not harass, discriminate, threaten, impersonate, spam, or publish exploitative ' +
          'or unlawful content. Give constructive feedback on quizzes. Do not present ' +
          'AI-generated material as verified professional advice.',
        ],
      },
      {
        title: 'Protect the service',
        paragraphs: [
          'Do not attempt to access another account’s private content, bypass limits or ' +
          'access controls, manipulate scores, distribute malware, or interfere with the ' +
          'service. Report suspected security issues privately to the support address and ' +
          'avoid sharing credentials or sensitive evidence in public comments.',
          'Reported public content may be removed, and republication may be held for ' +
          'moderator review. Contact support if you believe a decision was made in error.',
        ],
      },
    ],
  },
  {
    slug: 'accessibility',
    title: 'Inclusion and Accessibility',
    description: 'An inclusive learning environment with keyboard, touch, and audio choices.',
    sections: [
      {
        title: 'Learning with different needs',
        paragraphs: [
          'Ward Rounds welcomes learners with different backgrounds and abilities. Community ' +
          'contributions should be respectful and patient-centered. Discriminatory or ' +
          'harassing content can be reported through the public quiz controls.',
        ],
      },
      {
        title: 'Interface choices',
        paragraphs: [
          'The interface supports keyboard-operated answer controls, visible focus, ' +
          'responsive layouts, and reduced-motion preferences. Feedback includes text rather ' +
          'than relying only on color. Game audio can be muted, volume adjusted, and timer ' +
          'ticking disabled independently. Timed and untimed quiz options are available.',
          'We use automated accessibility checks and keyboard tests as part of development. ' +
          'These checks do not establish compatibility with every assistive technology or ' +
          'certify complete conformance. Generated content and uploaded material can still ' +
          'have accessibility limitations.',
        ],
      },
      {
        title: 'Tell us about a barrier',
        paragraphs: [
          'Email support with the page address, the task you were trying to complete, and ' +
          'your browser or assistive technology if you want to share it. Describe the barrier ' +
          'without sending medical or sensitive personal information. We use this feedback to ' +
          'prioritize improvements.',
        ],
      },
    ],
  },
];
