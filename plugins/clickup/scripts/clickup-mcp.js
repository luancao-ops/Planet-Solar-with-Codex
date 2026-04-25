#!/usr/bin/env node

const SERVER_INFO = {
  name: "clickup",
  version: "0.1.0",
};

const API_BASE_URL = process.env.CLICKUP_API_BASE_URL || "https://api.clickup.com/api/v2";
const API_KEY = process.env.CLICKUP_API_KEY;

const tools = [
  {
    name: "clickup_get_workspaces",
    description: "List the ClickUp workspaces available to the API token.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
  {
    name: "clickup_get_spaces",
    description: "List spaces in a ClickUp workspace.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["team_id"],
      properties: {
        team_id: {
          type: "string",
          description: "ClickUp team_id, which is the workspace ID in API v2.",
        },
        archived: { type: "boolean", default: false },
      },
    },
  },
  {
    name: "clickup_get_folders",
    description: "List folders in a ClickUp space.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["space_id"],
      properties: {
        space_id: { type: "string" },
        archived: { type: "boolean", default: false },
      },
    },
  },
  {
    name: "clickup_get_lists",
    description: "List ClickUp lists from a folder or directly from a space.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        folder_id: { type: "string" },
        space_id: { type: "string" },
        archived: { type: "boolean", default: false },
      },
      oneOf: [{ required: ["folder_id"] }, { required: ["space_id"] }],
    },
  },
  {
    name: "clickup_get_tasks",
    description: "List tasks in a ClickUp list.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["list_id"],
      properties: {
        list_id: { type: "string" },
        archived: { type: "boolean", default: false },
        include_closed: { type: "boolean", default: false },
        subtasks: { type: "boolean", default: true },
        page: { type: "integer", minimum: 0, default: 0 },
        order_by: {
          type: "string",
          enum: ["id", "created", "updated", "due_date"],
        },
        reverse: { type: "boolean", default: false },
      },
    },
  },
  {
    name: "clickup_get_task",
    description: "Fetch details for a single ClickUp task.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["task_id"],
      properties: {
        task_id: { type: "string" },
        include_subtasks: { type: "boolean", default: true },
      },
    },
  },
  {
    name: "clickup_create_task",
    description: "Create a new task in a ClickUp list.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["list_id", "name"],
      properties: {
        list_id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        markdown_description: { type: "string" },
        assignees: { type: "array", items: { type: "integer" } },
        tags: { type: "array", items: { type: "string" } },
        status: { type: "string" },
        priority: {
          anyOf: [{ type: "integer", minimum: 1, maximum: 4 }, { type: "null" }],
        },
        due_date: { type: "integer" },
        due_date_time: { type: "boolean" },
        start_date: { type: "integer" },
        start_date_time: { type: "boolean" },
        notify_all: { type: "boolean" },
        parent: {
          anyOf: [{ type: "string" }, { type: "null" }],
        },
      },
    },
  },
  {
    name: "clickup_update_task",
    description: "Update fields on an existing ClickUp task.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["task_id"],
      properties: {
        task_id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        markdown_description: { type: "string" },
        status: { type: "string" },
        priority: {
          anyOf: [{ type: "integer", minimum: 1, maximum: 4 }, { type: "null" }],
        },
        due_date: {
          anyOf: [{ type: "integer" }, { type: "null" }],
        },
        due_date_time: { type: "boolean" },
        start_date: {
          anyOf: [{ type: "integer" }, { type: "null" }],
        },
        start_date_time: { type: "boolean" },
        time_estimate: {
          anyOf: [{ type: "integer" }, { type: "null" }],
        },
        archived: { type: "boolean" },
        parent: {
          anyOf: [{ type: "string" }, { type: "null" }],
        },
        assignees: {
          type: "object",
          additionalProperties: false,
          properties: {
            add: { type: "array", items: { type: "integer" } },
            rem: { type: "array", items: { type: "integer" } },
          },
        },
      },
    },
  },
];

function readMessages(onMessage) {
  let buffer = Buffer.alloc(0);

  process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    while (true) {
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) {
        return;
      }

      const headerText = buffer.slice(0, headerEnd).toString("utf8");
      const lengthMatch = headerText.match(/Content-Length:\s*(\d+)/i);
      if (!lengthMatch) {
        throw new Error("Missing Content-Length header.");
      }

      const contentLength = Number(lengthMatch[1]);
      const messageEnd = headerEnd + 4 + contentLength;
      if (buffer.length < messageEnd) {
        return;
      }

      const body = buffer.slice(headerEnd + 4, messageEnd).toString("utf8");
      buffer = buffer.slice(messageEnd);
      onMessage(JSON.parse(body));
    }
  });
}

function sendMessage(payload) {
  const body = JSON.stringify(payload);
  const header = `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n`;
  process.stdout.write(header + body);
}

function sendResponse(id, result) {
  sendMessage({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message, data) {
  sendMessage({
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      ...(data === undefined ? {} : { data }),
    },
  });
}

function requireApiKey() {
  if (!API_KEY) {
    throw new Error("Missing CLICKUP_API_KEY. Set it before starting the ClickUp plugin.");
  }
}

async function clickupRequest(path, { method = "GET", query, body } = {}) {
  requireApiKey();

  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: API_KEY,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    throw new Error(`ClickUp API ${response.status}: ${JSON.stringify(data)}`);
  }

  return data;
}

function serializeResult(payload) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function pruneUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

async function callTool(name, args = {}) {
  switch (name) {
    case "clickup_get_workspaces":
      return serializeResult(await clickupRequest("/team"));
    case "clickup_get_spaces":
      return serializeResult(
        await clickupRequest(`/team/${args.team_id}/space`, {
          query: { archived: args.archived ?? false },
        }),
      );
    case "clickup_get_folders":
      return serializeResult(
        await clickupRequest(`/space/${args.space_id}/folder`, {
          query: { archived: args.archived ?? false },
        }),
      );
    case "clickup_get_lists": {
      const basePath = args.folder_id ? `/folder/${args.folder_id}/list` : `/space/${args.space_id}/list`;
      return serializeResult(
        await clickupRequest(basePath, {
          query: { archived: args.archived ?? false },
        }),
      );
    }
    case "clickup_get_tasks":
      return serializeResult(
        await clickupRequest(`/list/${args.list_id}/task`, {
          query: pruneUndefined({
            archived: args.archived ?? false,
            include_closed: args.include_closed ?? false,
            subtasks: args.subtasks ?? true,
            page: args.page ?? 0,
            order_by: args.order_by,
            reverse: args.reverse ?? false,
          }),
        }),
      );
    case "clickup_get_task":
      return serializeResult(
        await clickupRequest(`/task/${args.task_id}`, {
          query: { include_subtasks: args.include_subtasks ?? true },
        }),
      );
    case "clickup_create_task":
      return serializeResult(
        await clickupRequest(`/list/${args.list_id}/task`, {
          method: "POST",
          body: pruneUndefined({
            name: args.name,
            description: args.description,
            markdown_description: args.markdown_description,
            assignees: args.assignees,
            tags: args.tags,
            status: args.status,
            priority: args.priority,
            due_date: args.due_date,
            due_date_time: args.due_date_time,
            start_date: args.start_date,
            start_date_time: args.start_date_time,
            notify_all: args.notify_all,
            parent: args.parent,
          }),
        }),
      );
    case "clickup_update_task":
      return serializeResult(
        await clickupRequest(`/task/${args.task_id}`, {
          method: "PUT",
          body: pruneUndefined({
            name: args.name,
            description: args.description,
            markdown_description: args.markdown_description,
            status: args.status,
            priority: args.priority,
            due_date: args.due_date,
            due_date_time: args.due_date_time,
            start_date: args.start_date,
            start_date_time: args.start_date_time,
            time_estimate: args.time_estimate,
            archived: args.archived,
            parent: args.parent,
            assignees: args.assignees,
          }),
        }),
      );
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function handleMessage(message) {
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.method === "notifications/initialized") {
    return;
  }

  if (message.method === "initialize") {
    sendResponse(message.id, {
      protocolVersion: "2024-11-05",
      capabilities: {
        tools: {},
      },
      serverInfo: SERVER_INFO,
    });
    return;
  }

  if (message.method === "tools/list") {
    sendResponse(message.id, { tools });
    return;
  }

  if (message.method === "tools/call") {
    try {
      const result = await callTool(message.params?.name, message.params?.arguments);
      sendResponse(message.id, result);
    } catch (error) {
      sendResponse(message.id, {
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : String(error),
          },
        ],
        isError: true,
      });
    }
    return;
  }

  if (message.id !== undefined) {
    sendError(message.id, -32601, `Method not found: ${message.method}`);
  }
}

readMessages((message) => {
  handleMessage(message).catch((error) => {
    if (message && message.id !== undefined) {
      sendError(message.id, -32000, error instanceof Error ? error.message : String(error));
      return;
    }
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  });
});
