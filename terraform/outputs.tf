output "cloudwatch_log_group_name" {
  description = "Set AWS_LOG_GROUP to this value in the application configuration."
  value       = aws_cloudwatch_log_group.application.name
}

output "cloudwatch_reader_policy_arn" {
  description = "Attach this policy to the runtime IAM role used by the application."
  value       = aws_iam_policy.investigation_reader.arn
}

output "aws_region" {
  value = var.aws_region
}
