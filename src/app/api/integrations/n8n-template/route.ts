import { connection } from "next/server";

export async function GET() {
  await connection();

  const workflow = {
    name: "GAÜN TARGET TTO - Sosyal Medya Otomatik Yayınlama",
    nodes: [
      {
        parameters: {
          httpMethod: "POST",
          path: "target-tto-publish",
          responseMode: "responseNode",
          options: {},
        },
        id: "webhook-trigger",
        name: "TARGET TTO Webhook",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [220, 320],
      },
      {
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
            conditions: [
              {
                id: "check-linkedin",
                leftValue: "={{ $json.body.platforms.includes('linkedin') }}",
                rightValue: true,
                operator: { type: "boolean", operation: "true", singleValue: true },
              },
            ],
            combinator: "and",
          },
        },
        id: "if-linkedin",
        name: "LinkedIn Seçili mi?",
        type: "n8n-nodes-base.if",
        typeVersion: 2,
        position: [480, 140],
      },
      {
        parameters: {
          postAs: "organization",
          text: "={{ $('TARGET TTO Webhook').item.json.body.deliveries.linkedin.combinedText }}",
          shareMediaCategory: "NONE",
        },
        id: "linkedin-post",
        name: "LinkedIn Kurumsal Paylaşım",
        type: "n8n-nodes-base.linkedIn",
        typeVersion: 1,
        position: [740, 120],
      },
      {
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
            conditions: [
              {
                id: "check-instagram",
                leftValue: "={{ $json.body.platforms.includes('instagram') }}",
                rightValue: true,
                operator: { type: "boolean", operation: "true", singleValue: true },
              },
            ],
            combinator: "and",
          },
        },
        id: "if-instagram",
        name: "Instagram Seçili mi?",
        type: "n8n-nodes-base.if",
        typeVersion: 2,
        position: [480, 320],
      },
      {
        parameters: {
          method: "POST",
          url: "https://graph.instagram.com/v21.0/YOUR_IG_USER_ID/media",
          sendHeaders: true,
          headerParameters: {
            parameters: [
              {
                name: "Authorization",
                value: "Bearer YOUR_IG_ACCESS_TOKEN",
              },
            ],
          },
          sendBody: true,
          bodyParameters: {
            parameters: [
              {
                name: "image_url",
                value: "={{ $('TARGET TTO Webhook').item.json.body.post.photos[0]?.url }}",
              },
              {
                name: "caption",
                value: "={{ $('TARGET TTO Webhook').item.json.body.deliveries.instagram.combinedText }}",
              },
            ],
          },
        },
        id: "instagram-container",
        name: "1. Instagram Medya Hazırla",
        type: "n8n-nodes-base.httpRequest",
        typeVersion: 4.2,
        position: [740, 300],
      },
      {
        parameters: {
          method: "POST",
          url: "https://graph.instagram.com/v21.0/YOUR_IG_USER_ID/media_publish",
          sendHeaders: true,
          headerParameters: {
            parameters: [
              {
                name: "Authorization",
                value: "Bearer YOUR_IG_ACCESS_TOKEN",
              },
            ],
          },
          sendBody: true,
          bodyParameters: {
            parameters: [
              {
                name: "creation_id",
                value: "={{ $json.id }}",
              },
            ],
          },
        },
        id: "instagram-publish",
        name: "2. Instagram Yayınla",
        type: "n8n-nodes-base.httpRequest",
        typeVersion: 4.2,
        position: [980, 300],
      },
      {
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
            conditions: [
              {
                id: "check-x",
                leftValue: "={{ $json.body.platforms.includes('x') }}",
                rightValue: true,
                operator: { type: "boolean", operation: "true", singleValue: true },
              },
            ],
            combinator: "and",
          },
        },
        id: "if-x",
        name: "X Seçili mi?",
        type: "n8n-nodes-base.if",
        typeVersion: 2,
        position: [480, 500],
      },
      {
        parameters: {
          text: "={{ $('TARGET TTO Webhook').item.json.body.deliveries.x.combinedText }}",
          additionalFields: {},
        },
        id: "x-post",
        name: "X (Twitter) Paylaşım",
        type: "n8n-nodes-base.twitter",
        typeVersion: 2,
        position: [740, 480],
      },
      {
        parameters: {
          respondWith: "json",
          responseBody: "={{ JSON.stringify({ ok: true, receivedAt: new Date().toISOString() }) }}",
          options: {},
        },
        id: "webhook-response",
        name: "Başarılı Yanıt Dön",
        type: "n8n-nodes-base.respondToWebhook",
        typeVersion: 1.1,
        position: [1020, 320],
      },
    ],
    connections: {
      "TARGET TTO Webhook": {
        main: [
          [
            { node: "LinkedIn Seçili mi?", type: "main", index: 0 },
            { node: "Instagram Seçili mi?", type: "main", index: 0 },
            { node: "X Seçili mi?", type: "main", index: 0 },
            { node: "Başarılı Yanıt Dön", type: "main", index: 0 },
          ],
        ],
      },
      "LinkedIn Seçili mi?": {
        main: [[{ node: "LinkedIn Kurumsal Paylaşım", type: "main", index: 0 }], []],
      },
      "Instagram Seçili mi?": {
        main: [
          [{ node: "1. Instagram Medya Hazırla", type: "main", index: 0 }],
          [],
        ],
      },
      "1. Instagram Medya Hazırla": {
        main: [[{ node: "2. Instagram Yayınla", type: "main", index: 0 }]],
      },
      "X Seçili mi?": {
        main: [[{ node: "X (Twitter) Paylaşım", type: "main", index: 0 }], []],
      },
    },
    settings: {
      executionOrder: "v1",
    },
  };

  return new Response(JSON.stringify(workflow, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="target-tto-n8n-workflow.json"',
    },
  });
}
