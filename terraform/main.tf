data "aws_caller_identity" "current" {}

resource "aws_cloudwatch_log_group" "application" {
  name              = var.log_group_name
  retention_in_days = var.retention_in_days

  tags = {
    Project     = var.project_name
    Environment = "demo"
    ManagedBy   = "Terraform"
  }
}

# Attach this policy to the EC2 instance role, ECS task role, or other workload role
# used by the Express.js API/worker. Do not create long-lived IAM user keys for the app.
resource "aws_iam_policy" "investigation_reader" {
  name        = "${replace(var.project_name, "_", "-")}-cloudwatch-reader"
  description = "Read-only CloudWatch Logs Insights permissions for the configured application log group."

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListLogGroups"
        Effect   = "Allow"
        Action   = ["logs:DescribeLogGroups"]
        Resource = "*"
      },
      {
        Sid    = "QueryConfiguredLogGroup"
        Effect = "Allow"
        Action = [
          "logs:StartQuery"
        ]
        Resource = "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:${var.log_group_name}:*"
      },
      {
        Sid    = "ReadAndStopQueries"
        Effect = "Allow"
        Action = [
          "logs:GetQueryResults",
          "logs:StopQuery"
        ]
        Resource = "*"
      }
    ]
  })
}
