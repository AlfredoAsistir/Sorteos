using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace eLotto.Migrations
{
    /// <inheritdoc />
    public partial class AddWalletGiftAudit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AssignedByUserId",
                table: "WalletTransactions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "GiftRequestId",
                table: "WalletTransactions",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_WalletTransactions_AssignedByUserId",
                table: "WalletTransactions",
                column: "AssignedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_WalletTransactions_GiftRequestId",
                table: "WalletTransactions",
                column: "GiftRequestId",
                unique: true,
                filter: "[GiftRequestId] IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_WalletTransactions_GiftAudit",
                table: "WalletTransactions",
                sql: "[Type] <> 7 OR ([AssignedByUserId] IS NOT NULL AND [GiftRequestId] IS NOT NULL AND [Amount] > 0 AND [Status] = 2 AND [CompletedAt] IS NOT NULL)");

            migrationBuilder.AddForeignKey(
                name: "FK_WalletTransactions_Users_AssignedByUserId",
                table: "WalletTransactions",
                column: "AssignedByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_WalletTransactions_Users_AssignedByUserId",
                table: "WalletTransactions");

            migrationBuilder.DropIndex(
                name: "IX_WalletTransactions_AssignedByUserId",
                table: "WalletTransactions");

            migrationBuilder.DropIndex(
                name: "IX_WalletTransactions_GiftRequestId",
                table: "WalletTransactions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_WalletTransactions_GiftAudit",
                table: "WalletTransactions");

            migrationBuilder.DropColumn(
                name: "AssignedByUserId",
                table: "WalletTransactions");

            migrationBuilder.DropColumn(
                name: "GiftRequestId",
                table: "WalletTransactions");
        }
    }
}
