module.exports = {
  apps: [
    {
      name: "backend",
      script: "npm",
      args: "start", // expects "start" script in package.json
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
