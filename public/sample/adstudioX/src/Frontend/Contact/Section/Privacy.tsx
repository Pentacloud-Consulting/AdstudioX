import React from "react";
import LegalPageLayout, {
  LegalSectionItem,
} from "@/Frontend/Components/LegalPageLayout";

const PRIVACY_SECTIONS: LegalSectionItem[] = [
  {
    num: "01",
    heading: "1. Overview & Zero-Retention BYOS Architecture",
    paragraphs: [
      'AdstudioX.com ("Ad Studio X," "we," "our," or "us") is a proprietary software-as-a-service (SaaS) platform developed and operated by Pentalcloud Consulting.',
      "Ad Studio X is built on a strict Zero-Retention, Bring Your Own Storage (BYOS) architecture. We do not store, archive, sell, or retain your business data, social media content, CRM customer lists, or analytics on our servers.",
    ],
    bullets: [
      {
        label: "Client-Controlled Storage:",
        text: "During onboarding, each client connects their own external storage infrastructure (such as MongoDB, Amazon Web Services [AWS], or Google Cloud Platform [GCP]) via our dedicated storage connectors. All files, media assets, post drafts, sentiment outputs, and reporting metrics accessed or generated through Ad Studio X are routed directly to and stored exclusively within the client's designated storage environment.",
      },
      {
        label: "Testing / Sandbox Environment:",
        text: "During authorized pre-production or internal testing phases, temporary test records are isolated within a dedicated MongoDB test instance solely for functional validation and are purged upon completion of testing.",
      },
    ],
  },
  {
    num: "02",
    heading: "2. Information Processed in Transit",
    paragraphs: [
      "To execute your workflows across connected platforms—including Meta (Facebook and Instagram), LinkedIn, and supported CRM integrations—Ad Studio X processes the following categories of data strictly in volatile memory (in transit):",
    ],
    bullets: [
      {
        label: "Authentication & Authorization Tokens:",
        text: "OAuth 2.0 access tokens, refresh tokens, and account identifiers required to authenticate with Meta Graph API, LinkedIn APIs, CRM APIs, and your chosen BYOS database/cloud connector.",
      },
      {
        label: "Social Content & Engagement Data:",
        text: "Post copy, media files, comments, reactions, and public profile/page metadata retrieved from or published to your connected social accounts.",
      },
      {
        label: "CRM Audience Segments (Hashed in Transit):",
        text: "Customer identifiers (such as email addresses or phone numbers) pulled from your connected CRM are cryptographically hashed (SHA-256) in memory prior to transmission to Meta Custom Audiences or LinkedIn Matched Audiences, and are immediately purged from memory once the API transmission completes.",
      },
      {
        label: "Account & Billing Metadata:",
        text: "Basic administrative details (name, work email, company name, and subscription status) required to manage your Pentalcloud Consulting / Ad Studio X workspace login.",
      },
    ],
  },
  {
    num: "03",
    heading: "3. How We Use Information",
    paragraphs: [
      "We process data strictly as a technical data processor acting on your explicit instructions to:",
    ],
    bullets: [
      {
        text: "Authenticate and maintain connections between your CRM, social channels (Facebook, Instagram, LinkedIn), and your BYOS storage server.",
      },
      {
        text: "Create, schedule, publish, and monitor social media posts and paid campaigns.",
      },
      {
        text: "Perform real-time sentiment analysis on post comments and engagement streams, writing the resulting scores directly to your connected storage.",
      },
      {
        text: "Sync hashed audience segments to your authorized advertising accounts.",
      },
    ],
  },
  {
    num: "04",
    heading: "4. Third-Party Platform Integrations",
    paragraphs: [
      "Ad Studio X integrates with official third-party APIs, including Meta Platforms, Inc. (Facebook Graph API & Instagram Graph API) and LinkedIn Corporation (LinkedIn Marketing & Community Management APIs). Your use of those platforms through Ad Studio X is also governed by Meta’s Privacy Policy and LinkedIn’s Privacy Policy. We never use data obtained via Meta or LinkedIn APIs for advertising surveillance, data brokering, or model training.",
    ],
  },
  {
    num: "05",
    heading: "5. Data Security & Responsibility",
    paragraphs: [
      "While Ad Studio X encrypts all data in transit using TLS 1.3 and encrypts active API connection credentials, you retain sole ownership, custody, and security responsibility for all data stored within your connected MongoDB, AWS, or GCP servers. Pentalcloud Consulting is not responsible for data loss, unauthorized access, or retention policies configured within your self-hosted or cloud-managed storage infrastructure.",
    ],
  },
  {
    num: "06",
    heading: "6. Your Rights & Contact Information",
    paragraphs: [
      "Depending on your jurisdiction (including GDPR, CCPA/CPRA, and UAE PDPL), you have the right to access, rectify, export, or delete your account metadata or revoke third-party API permissions at any time. To exercise these rights or contact our Data Protection team, reach out to:",
    ],
    contactCard: {
      company: "Pentalcloud Consulting",
      website: "https://adstudiox.com",
      email: "privacy@adstudiox.com",
    },
  },
];

export default function PrivacySection() {
  return (
    <LegalPageLayout
      eyebrow="AdstudioX.com • Pentalcloud Consulting"
      subBadge="Zero-Retention • Bring Your Own Storage (BYOS)"
      titlePrefix="Privacy"
      titleHighlight="Policy"
      effectiveDate="December 2, 2026"
      lastUpdated="December 2, 2026"
      activePath="/privacy"
      sections={PRIVACY_SECTIONS}
      copyrightNotice="© 2026 Pentalcloud Consulting. All rights reserved. • AdstudioX.com"
    />
  );
}
