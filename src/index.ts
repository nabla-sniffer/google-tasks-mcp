import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { google, tasks_v1 } from "googleapis";
import { loadSavedClient } from "./oauth.js";

const server = new Server(
  { name: "google-tasks-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

function getTasksClient(): tasks_v1.Tasks {
  const auth = loadSavedClient();
  return google.tasks({ version: "v1", auth });
}

const TOOLS = [
  {
    name: "list_task_lists",
    description: "List all Google Tasks task lists.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_tasks",
    description: "List tasks in a given task list.",
    inputSchema: {
      type: "object",
      properties: {
        taskListId: { type: "string", description: "ID of the task list (from list_task_lists)" },
        includeCompleted: { type: "boolean", description: "Include completed tasks. Default false." },
      },
      required: ["taskListId"],
      additionalProperties: false,
    },
  },
  {
    name: "create_task",
    description: "Create a new task in a task list.",
    inputSchema: {
      type: "object",
      properties: {
        taskListId: { type: "string", description: "ID of the task list" },
        title: { type: "string", description: "Task title" },
        notes: { type: "string", description: "Optional notes/description" },
        due: { type: "string", description: "Optional due date, RFC3339 (e.g. 2026-08-01T00:00:00Z)" },
      },
      required: ["taskListId", "title"],
      additionalProperties: false,
    },
  },
  {
    name: "complete_task",
    description: "Mark a task as completed.",
    inputSchema: {
      type: "object",
      properties: {
        taskListId: { type: "string" },
        taskId: { type: "string" },
      },
      required: ["taskListId", "taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_task",
    description: "Delete a task.",
    inputSchema: {
      type: "object",
      properties: {
        taskListId: { type: "string" },
        taskId: { type: "string" },
      },
      required: ["taskListId", "taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "update_task",
    description: "Update a task's title, notes, and/or due date.",
    inputSchema: {
      type: "object",
      properties: {
        taskListId: { type: "string" },
        taskId: { type: "string" },
        title: { type: "string" },
        notes: { type: "string" },
        due: { type: "string", description: "RFC3339 due date" },
      },
      required: ["taskListId", "taskId"],
      additionalProperties: false,
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  const tasks = getTasksClient();

  try {
    switch (name) {
      case "list_task_lists": {
        const res = await tasks.tasklists.list();
        return textResult(res.data.items ?? []);
      }

      case "list_tasks": {
        const { taskListId, includeCompleted } = args as {
          taskListId: string;
          includeCompleted?: boolean;
        };
        const res = await tasks.tasks.list({
          tasklist: taskListId,
          showCompleted: !!includeCompleted,
          showHidden: !!includeCompleted,
        });
        return textResult(res.data.items ?? []);
      }

      case "create_task": {
        const { taskListId, title, notes, due } = args as {
          taskListId: string;
          title: string;
          notes?: string;
          due?: string;
        };
        const res = await tasks.tasks.insert({
          tasklist: taskListId,
          requestBody: { title, notes, due },
        });
        return textResult(res.data);
      }

      case "complete_task": {
        const { taskListId, taskId } = args as { taskListId: string; taskId: string };
        const res = await tasks.tasks.patch({
          tasklist: taskListId,
          task: taskId,
          requestBody: { status: "completed" },
        });
        return textResult(res.data);
      }

      case "delete_task": {
        const { taskListId, taskId } = args as { taskListId: string; taskId: string };
        await tasks.tasks.delete({ tasklist: taskListId, task: taskId });
        return textResult({ deleted: true, taskId });
      }

      case "update_task": {
        const { taskListId, taskId, title, notes, due } = args as {
          taskListId: string;
          taskId: string;
          title?: string;
          notes?: string;
          due?: string;
        };
        const res = await tasks.tasks.patch({
          tasklist: taskListId,
          task: taskId,
          requestBody: { title, notes, due },
        });
        return textResult(res.data);
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err: any) {
    return {
      content: [{ type: "text", text: `Error: ${err.message ?? String(err)}` }],
      isError: true,
    };
  }
});

function textResult(data: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
