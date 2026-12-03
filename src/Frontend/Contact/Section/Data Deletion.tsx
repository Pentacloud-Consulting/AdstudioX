import React from "react";
import LegalPageLayout, {
  LegalSectionItem,
} from "@/Frontend/Components/LegalPageLayout";

const DELETION_SECTIONS: LegalSectionItem[] = [
  {
    num: "01",
    heading: "Step 1: Disconnect Social & Storage Integrations Inside Ad Studio X",
    bullets: [
      { text: "Log in to your workspace at https://adstudiox.com." },
      { text: "Navigate to Settings → Integrations & Connectors." },
      {
        text: "Click Disconnect next to your connected Facebook, Instagram, LinkedIn, CRM, and Storage (MongoDB / AWS / GCP) connectors.",
      },
      {
        text: "This immediately purges all encrypted OAuth access tokens and connection strings from Ad Studio X's active session vault.",
      },
    ],
  },
  {
    num: "02",
    heading:
      "Step 2: Revoke App Permissions Directly on Facebook / Instagram / LinkedIn",
    paragraphs: [
      "To ensure complete disconnection from your social accounts:",
    ],
    subGroups: [
      {
        title: "For Facebook & Instagram:",
        items: [
          "Go to your Facebook Account Settings & Privacy → Settings.",
          "Navigate to Security and Login → Business Integrations (or Apps and Websites).",
          "Locate Ad Studio X, select it, and click Remove.",
        ],
      },
      {
        title: "For LinkedIn:",
        items: [
          "Go to your LinkedIn Settings & Privacy → Data privacy.",
          "Select Other applications → Permitted services.",
          "Locate Ad Studio X and click Remove.",
        ],
      },
    ],
  },
  {
    num: "03",
    heading: "Step 3: Delete Stored Data on Your Own Storage Server",
    paragraphs: [
      "Because all files, folders, post logs, and reports generated via Ad Studio X are stored directly inside your own MongoDB, AWS, or GCP environment, you retain full administrative control to delete those collections or buckets directly within your cloud console at any time.",
    ],
  },
  {
    num: "04",
    heading: "Step 4: Request Complete Account & Workspace Deletion",
    paragraphs: [
      "If you would like Pentalcloud Consulting to permanently delete your Ad Studio X administrative login record (name, email, and workspace ID) or confirm sandbox test data erasure:",
    ],
    bullets: [
      {
        text: "Send an email to privacy@adstudiox.com with the subject line: Data Deletion Request – [Your Account Email].",
      },
      {
        text: "We will permanently purge your administrative workspace record within 48 hours and send you a written confirmation receipt.",
      },
    ],
    contactCard: {
      company: "Pentalcloud Consulting",
      website: "https://adstudiox.com",
      email: "privacy@adstudiox.com",
    },
  },
];

export default function DataDeletionSection() {
  return (
    <LegalPageLayout
      eyebrow="AdstudioX.com • Pentalcloud Consulting"
      titlePrefix="User Data Deletion"
      titleHighlight="Instructions"
      effectiveDate="December 2, 2026"
      lastUpdated="December 2, 2026"
      introCallout={{
        label: "Zero-Retention Notice:",
        text: "AdstudioX.com (by Pentalcloud Consulting) operates on a Zero-Retention, Bring Your Own Storage (BYOS) model. We do not store your social media posts, uploaded files, CRM customer records, or analytics on Ad Studio X servers—all operational data is written directly to your own connected MongoDB, AWS, or GCP storage infrastructure.",
      }}
      introParagraph="Because we do not retain your business or social platform data, deleting your data and revoking platform access takes less than two minutes through the steps below:"
      activePath="/data-deletion"
      sections={DELETION_SECTIONS}
      copyrightNotice="© 2026 Pentalcloud Consulting. All rights reserved. • AdstudioX.com"
    />
  );
}
