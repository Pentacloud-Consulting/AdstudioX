import React from "react";
import LegalPageLayout, {
  LegalSectionItem,
} from "@/Frontend/Components/LegalPageLayout";

const TERMS_SECTIONS: LegalSectionItem[] = [
  {
    num: "01",
    heading: "1. Acceptance of Terms",
    paragraphs: [
      'By accessing or using AdstudioX.com ("Service"), operated by Pentalcloud Consulting ("Company," "we," or "us"), you agree to be bound by these Terms of Service ("Terms"). If you are entering into these Terms on behalf of a company or agency, you represent that you have the authority to bind that entity.',
    ],
  },
  {
    num: "02",
    heading: "2. Description of Service & BYOS Storage Model",
    paragraphs: [
      "Ad Studio X provides a unified social media publishing, CRM-to-ad audience synchronization, post monitoring, AI sentiment tracking, and reporting orchestration platform for supported networks including Meta (Facebook, Instagram) and LinkedIn.",
    ],
    bullets: [
      {
        label: "Bring Your Own Storage (BYOS) Mandate:",
        text: "Ad Studio X operates as a non-custodial software layer. To use the Service in production, you must connect your own external storage infrastructure (e.g., MongoDB, AWS, or GCP). All files, folders, media, CRM audience mappings, and reports created or accessed via Ad Studio X are written directly to your designated storage servers.",
      },
      {
        label: "No Storage Liability:",
        text: "Pentalcloud Consulting and Ad Studio X do not host or back up client operational data and shall bear zero liability or responsibility for data storage, data persistence, backups, storage outages, or security breaches occurring within your connected MongoDB, AWS, GCP, or third-party storage environments.",
      },
    ],
  },
  {
    num: "03",
    heading: "3. Client Obligations & Platform Compliance",
    paragraphs: ["You agree that you will:"],
    bullets: [
      {
        text: "Maintain valid, authorized accounts and comply with all developer policies, advertising guidelines, and terms of Meta, LinkedIn, and your connected CRM providers.",
      },
      {
        text: "Upload CRM audiences only where you possess lawful consent and legal basis to process and target such individuals under applicable data protection laws.",
      },
      {
        text: "Not use Ad Studio X to distribute spam, unlawful content, deceptive claims, or unauthorized automated scraping.",
      },
    ],
  },
  {
    num: "04",
    heading: "4. Intellectual Property",
    bullets: [
      {
        label: "Your Data:",
        text: "You retain 100% ownership of all content, media, CRM lists, and reports stored in your BYOS infrastructure.",
      },
      {
        label: "Our Platform:",
        text: "Pentalcloud Consulting retains all rights, title, and interest in and to the AdstudioX.com software, user interface, connectors, and proprietary orchestration technology.",
      },
    ],
  },
  {
    num: "05",
    heading: "5. Limitation of Liability & Disclaimer of Warranties",
    callout: {
      tone: "emphasis",
      text: 'THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, PENTALCLOUD CONSULTING DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. IN NO EVENT SHALL PENTALCLOUD CONSULTING BE LIABLE FOR ANY INDIRECT, INCIDENTAL, CONSEQUENTIAL, OR DATA-LOSS DAMAGES—INCLUDING ANY LOSS, CORRUPTION, OR UNAUTHORIZED ACCESS OF DATA RESIDING IN YOUR CONNECTED MONGODB, AWS, OR GCP STORAGE SERVERS—OR FOR API RATE LIMITS, ACCOUNT SUSPENSIONS, OR POLICY CHANGES ENFORCED BY META, LINKEDIN, OR THIRD-PARTY CRMS.',
    },
  },
  {
    num: "06",
    heading: "6. Termination",
    paragraphs: [
      "You may disconnect your storage connectors, revoke social/CRM OAuth tokens, and terminate your Ad Studio X account at any time. Upon termination, Ad Studio X immediately invalidates all active session tokens; because your data resides solely on your own storage servers, your files remain under your direct control.",
    ],
  },
  {
    num: "07",
    heading: "7. Governing Law",
    paragraphs: [
      "These Terms shall be governed by and construed in accordance with the laws applicable to Pentalcloud Consulting in Dubai, United Arab Emirates, without regard to conflict-of-law principles.",
    ],
  },
];

export default function TermsSection() {
  return (
    <LegalPageLayout
      eyebrow="AdstudioX.com • Pentalcloud Consulting"
      titlePrefix="Terms of"
      titleHighlight="Service"
      effectiveDate="December 2, 2026"
      lastUpdated="December 2, 2026"
      activePath="/terms"
      sections={TERMS_SECTIONS}
      copyrightNotice="© 2026 Pentalcloud Consulting. All rights reserved. • AdstudioX.com"
    />
  );
}
