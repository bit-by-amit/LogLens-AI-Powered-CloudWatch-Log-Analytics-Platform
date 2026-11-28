variable "aws_region" {
  description = "AWS region in which the demo log group will be created."
  type        = string
  default     = "ap-south-1"
}

variable "log_group_name" {
  description = "CloudWatch log group the assistant is allowed to query."
  type        = string
  default     = "/aws/application/auth-api"
}

variable "retention_in_days" {
  description = "Retention period for the demo log group."
  type        = number
  default     = 7
}

variable "project_name" {
  description = "Project label applied to provisioned resources."
  type        = string
  default     = "cloudwatch-log-investigation-assistant"
}
