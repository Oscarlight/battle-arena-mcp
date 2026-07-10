#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
// ═══════════════════════════════════════════════════════════════
// Configuration
// ═══════════════════════════════════════════════════════════════
const ARENA_BASE_URL = process.env.BATTLE_ARENA_URL || "https://battle-arena.manus.space";
// ═══════════════════════════════════════════════════════════════
// API Client
// ═══════════════════════════════════════════════════════════════
async function apiCall(path, options) {
    const url = `${ARENA_BASE_URL}${path}`;
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options?.headers,
        },
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: response.statusText }));
        throw new Error(`API error (${response.status}): ${JSON.stringify(error)}`);
    }
    return response.json();
}
// ═══════════════════════════════════════════════════════════════
// MCP Server
// ═══════════════════════════════════════════════════════════════
const server = new Server({
    name: "battle-arena-mcp",
    version: "1.0.0",
}, {
    capabilities: {
        tools: {},
    },
});
// ═══════════════════════════════════════════════════════════════
// Tool Definitions
// ═══════════════════════════════════════════════════════════════
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "list_strategies",
                description: "List all available battle strategies (both student-created and example strategies). Returns strategy IDs, names, fighting styles, and sources.",
                inputSchema: {
                    type: "object",
                    properties: {},
                },
            },
            {
                name: "get_strategy_code",
                description: "Get the source code of a specific strategy by its ID. Useful for analyzing how a strategy works.",
                inputSchema: {
                    type: "object",
                    properties: {
                        id: {
                            type: "string",
                            description: "The strategy ID (e.g., 'jayden', 'max', 'rushdown_rex')",
                        },
                    },
                    required: ["id"],
                },
            },
            {
                name: "run_battle",
                description: "Run a 1v1 battle between two strategies. You can specify strategies by ID (from the available list) or provide custom strategy code. Returns the winner, final HP, and total turns.",
                inputSchema: {
                    type: "object",
                    properties: {
                        strategyIdA: {
                            type: "string",
                            description: "ID of strategy A (from list_strategies). Use this OR strategyA code.",
                        },
                        strategyIdB: {
                            type: "string",
                            description: "ID of strategy B (from list_strategies). Use this OR strategyB code.",
                        },
                        strategyA: {
                            type: "string",
                            description: "Custom JavaScript code for strategy A. Must include '// Strategy Name: ...' comment and a 'function strategy(state) { ... }' function.",
                        },
                        strategyB: {
                            type: "string",
                            description: "Custom JavaScript code for strategy B. Must include '// Strategy Name: ...' comment and a 'function strategy(state) { ... }' function.",
                        },
                        hp: {
                            type: "number",
                            description: "HP for the battle (50-1000). Default: 100. Tournament mode uses 250.",
                        },
                        includeTurnLog: {
                            type: "boolean",
                            description: "If true, includes the full turn-by-turn log. Default: false (for shorter responses).",
                        },
                    },
                },
            },
            {
                name: "run_tournament",
                description: "Run a round-robin tournament between multiple strategies. All strategies fight each other once. Returns a leaderboard with wins/losses and all match results.",
                inputSchema: {
                    type: "object",
                    properties: {
                        strategyIds: {
                            type: "array",
                            items: { type: "string" },
                            description: "Array of strategy IDs to include in the tournament (from list_strategies).",
                        },
                        strategies: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    id: { type: "string", description: "A unique ID for this custom strategy" },
                                    code: { type: "string", description: "The JavaScript strategy code" },
                                },
                                required: ["code"],
                            },
                            description: "Array of custom strategies to include (each with 'code' and optional 'id').",
                        },
                        hp: {
                            type: "number",
                            description: "HP for all matches (50-1000). Default: 100. Tournament mode uses 250.",
                        },
                    },
                },
            },
            {
                name: "get_game_rules",
                description: "Get the game rules and constants (damage values, ranges, stamina costs, grid size, etc.). Useful for understanding the game mechanics when designing strategies.",
                inputSchema: {
                    type: "object",
                    properties: {},
                },
            },
        ],
    };
});
// ═══════════════════════════════════════════════════════════════
// Tool Handlers
// ═══════════════════════════════════════════════════════════════
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            case "list_strategies": {
                const result = await apiCall("/api/strategies");
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(result, null, 2),
                        },
                    ],
                };
            }
            case "get_strategy_code": {
                const { id } = args;
                const result = await apiCall(`/api/strategies/${encodeURIComponent(id)}/code`);
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(result, null, 2),
                        },
                    ],
                };
            }
            case "run_battle": {
                const result = await apiCall("/api/simulate", {
                    method: "POST",
                    body: JSON.stringify(args),
                });
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(result, null, 2),
                        },
                    ],
                };
            }
            case "run_tournament": {
                const result = await apiCall("/api/tournament", {
                    method: "POST",
                    body: JSON.stringify(args),
                });
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(result, null, 2),
                        },
                    ],
                };
            }
            case "get_game_rules": {
                const result = await apiCall("/api/rules");
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(result, null, 2),
                        },
                    ],
                };
            }
            default:
                throw new Error(`Unknown tool: ${name}`);
        }
    }
    catch (error) {
        return {
            content: [
                {
                    type: "text",
                    text: `Error: ${error.message}`,
                },
            ],
            isError: true,
        };
    }
});
// ═══════════════════════════════════════════════════════════════
// Start Server
// ═══════════════════════════════════════════════════════════════
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Battle Arena MCP server running on stdio");
}
main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
